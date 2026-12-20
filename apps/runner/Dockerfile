FROM rust:1.90-slim-trixie AS builder
RUN apt-get update && apt-get install -y --no-install-recommends \
    g++ pkg-config libharfbuzz-dev libwoff-dev fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
WORKDIR /build
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && touch src/main.rs && cargo fetch --locked
COPY build.rs ./
COPY src/ src/
RUN RUNNER_TEST_FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf cargo test --locked -- --include-ignored \
    && cargo build --release --locked

FROM debian:trixie-slim
RUN apt-get -o Acquire::Retries=5 update \
    && apt-get -o Acquire::Retries=5 install -y --no-install-recommends \
        libharfbuzz-subset0 libwoff1 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=builder /build/target/release/emfont-runner /usr/local/bin/
USER 65532:65532
ENTRYPOINT ["emfont-runner"]
