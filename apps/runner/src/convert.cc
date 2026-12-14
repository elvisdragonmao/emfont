#include <hb-subset.h>
#include <hb-ot.h>
#include <woff2/decode.h>
#include <woff2/encode.h>
#include <algorithm>
#include <cstdint>
#include <memory>
#include <vector>

// Keep all native allocations on this side of the ABI. The source bytes
// are borrowed from Rust until the preprocessed face is destroyed.
namespace {
using Face = std::unique_ptr<hb_face_t, decltype(&hb_face_destroy)>;
using Blob = std::unique_ptr<hb_blob_t, decltype(&hb_blob_destroy)>;
using Set = std::unique_ptr<hb_set_t, decltype(&hb_set_destroy)>;
using Input = std::unique_ptr<hb_subset_input_t, decltype(&hb_subset_input_destroy)>;

Face read_face(const uint8_t *data, unsigned len) {
    Blob blob(hb_blob_create(reinterpret_cast<const char *>(data), len,
                             HB_MEMORY_MODE_READONLY, nullptr, nullptr), hb_blob_destroy);
    return Face(hb_face_create(blob.get(), 0), hb_face_destroy);
}

bool has_table(hb_face_t *face, hb_tag_t tag) {
    Blob t(hb_face_reference_table(face, tag), hb_blob_destroy);
    return hb_blob_get_length(t.get()) != 0;
}

// Read back the actual WOFF2, including glyf transforms, before publishing.
bool verify(const std::vector<uint8_t> &bytes, const hb_set_t *expected) {
    std::vector<uint8_t> decoded(woff2::ComputeWOFF2FinalSize(bytes.data(), bytes.size()));
    if (decoded.empty() || !woff2::ConvertWOFF2ToTTF(decoded.data(), decoded.size(),
                                                     bytes.data(), bytes.size())) return false;
    auto face = read_face(decoded.data(), decoded.size());
    Set actual(hb_set_create(), hb_set_destroy);
    hb_face_collect_unicodes(face.get(), actual.get());
    return hb_set_is_equal(actual.get(), expected);
}
}

extern "C" hb_face_t *load_font(const uint8_t *data, unsigned len,
                                 uint32_t *points, unsigned *count) {
    auto face = read_face(data, len);
    if (!hb_face_get_glyph_count(face.get()) || hb_ot_var_has_data(face.get()) ||
        (!has_table(face.get(), HB_TAG('g','l','y','f')) &&
         !has_table(face.get(), HB_TAG('C','F','F',' ')))) return nullptr;
    Set cmap(hb_set_create(), hb_set_destroy);
    hb_face_collect_unicodes(face.get(), cmap.get());
    const auto n = hb_set_get_population(cmap.get());
    if (!n || n > *count || !hb_set_allocation_successful(cmap.get())) return nullptr;
    *count = hb_set_next_many(cmap.get(), HB_SET_VALUE_INVALID, points, n);
    return *count == n ? hb_subset_preprocess(face.get()) : nullptr;
}

// Returned memory belongs to the caller and must be released with free_pack.
extern "C" const uint8_t *build_pack(hb_face_t *face, const uint32_t *points,
                                      unsigned count, size_t *size) noexcept try {
    Input input(hb_subset_input_create_or_fail(), hb_subset_input_destroy);
    if (!input) return nullptr;
#if HB_VERSION_ATLEAST(11, 1, 0)
    // HarfBuzz 11.1+ otherwise adds mirrored code points (e.g. U+220B)
    // assigned to other packs. Keep GSUB/GPOS closure enabled.
    hb_subset_input_set_flags(input.get(), HB_SUBSET_FLAGS_NO_BIDI_CLOSURE);
#endif
    for (auto key : {HB_SUBSET_SETS_LAYOUT_FEATURE_TAG, HB_SUBSET_SETS_LAYOUT_SCRIPT_TAG,
                     HB_SUBSET_SETS_NAME_ID, HB_SUBSET_SETS_NAME_LANG_ID}) {
        auto set = hb_subset_input_set(input.get(), key);
        hb_set_clear(set);
        hb_set_invert(set);
    }
    auto wanted = hb_subset_input_unicode_set(input.get());
    hb_set_add_sorted_array(wanted, points, count);
    if (hb_set_get_population(wanted) != count) return nullptr;
    Face result(hb_subset_or_fail(face, input.get()), hb_face_destroy);
    if (!result) return nullptr;
    Blob sfnt(hb_face_reference_blob(result.get()), hb_blob_destroy);
    unsigned len = 0;
    auto data = reinterpret_cast<const uint8_t *>(hb_blob_get_data(sfnt.get(), &len));
    if (!len) return nullptr;
    woff2::WOFF2Params options;
    options.brotli_quality = 11;
    options.allow_transforms = true;
    size_t n = woff2::MaxWOFF2CompressedSize(data, len);
    std::vector<uint8_t> bytes(n);
    if (!woff2::ConvertTTFToWOFF2(data, len, bytes.data(), &n, options)) return nullptr;
    bytes.resize(n);
    if (!verify(bytes, wanted)) return nullptr;
    *size = n;
    auto copy = new uint8_t[n];
    std::copy(bytes.begin(), bytes.end(), copy);
    return copy;
} catch (...) {
    return nullptr;
}

extern "C" void free_pack(const uint8_t *data) { delete[] data; }
