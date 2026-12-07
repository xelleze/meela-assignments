# Rust backend

From the `backend` directory, start the development database and API with a current Rust toolchain and Docker Compose.

```sh
docker compose up -d --wait db
cargo run
```

## Local backend checks

Run the checks from `backend/`. By default, rustup uses the local `rust-toolchain.toml` to select Rust 1.88.0 and install rustfmt and Clippy as needed.

If you use the GNU linker on 64-bit x86 Windows, install the matching tools once and select that toolchain for your PowerShell session.

```powershell
rustup toolchain install 1.88.0-x86_64-pc-windows-gnu --profile minimal --component rustfmt --component clippy
$env:RUSTUP_TOOLCHAIN = '1.88.0-x86_64-pc-windows-gnu'
```

Run these checks on any supported platform.

```sh
cargo fmt --all --check
cargo check --locked --all-targets
cargo clippy --locked --all-targets -- -D warnings
```
