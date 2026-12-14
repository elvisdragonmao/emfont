use anyhow::{Result, ensure};
use std::ffi::{CStr, c_char, c_void};
use std::marker::PhantomData;

unsafe extern "C" {
    fn load_font(data: *const u8, len: u32, points: *mut u32, count: *mut u32) -> *mut c_void;
    fn hb_face_destroy(face: *mut c_void);
    fn hb_version_string() -> *const c_char;
    fn build_pack(face: *mut c_void, points: *const u32, count: u32, size: *mut usize)
    -> *const u8;
    fn free_pack(data: *const u8);
}

pub fn version() -> &'static str {
    // HarfBuzz returns an immutable, process-lifetime string.
    unsafe { CStr::from_ptr(hb_version_string()).to_str().unwrap() }
}

pub struct Face<'a>(*mut c_void, PhantomData<&'a [u8]>);

impl<'a> Face<'a> {
    pub fn load(bytes: &'a [u8]) -> Result<(Self, Vec<u32>)> {
        let mut n = 0x110000;
        let mut cmap = vec![0; n as usize];
        // Native code borrows bytes for the lifetime of Face and writes at most n entries.
        let face = unsafe {
            load_font(
                bytes.as_ptr(),
                bytes.len().try_into()?,
                cmap.as_mut_ptr(),
                &mut n,
            )
        };
        ensure!(
            !face.is_null(),
            "expected a static TTF or OTF with Unicode coverage"
        );
        cmap.truncate(n as usize);
        Ok((Self(face, PhantomData), cmap))
    }

    pub fn encode(&self, points: &[u32]) -> Result<Vec<u8>> {
        let mut n = 0;
        // build_pack returns either null or n verified WOFF2 bytes allocated in C++.
        unsafe {
            let ptr = build_pack(self.0, points.as_ptr(), points.len().try_into()?, &mut n);
            ensure!(
                !ptr.is_null(),
                "failed subsetting, encoding, or cmap round-trip"
            );
            let bytes = std::slice::from_raw_parts(ptr, n).to_vec();
            free_pack(ptr);
            Ok(bytes)
        }
    }
}

impl Drop for Face<'_> {
    fn drop(&mut self) {
        // This is the sole reference returned by hb_subset_preprocess.
        unsafe { hb_face_destroy(self.0) }
    }
}
