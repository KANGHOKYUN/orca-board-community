//! The web server and desktop app share the same local, read-only Orca collector.
pub mod board;
pub mod history;
#[cfg(feature = "web")]
pub mod http;
pub mod model;
pub mod orca;
pub mod records;
mod usage;
mod views;
