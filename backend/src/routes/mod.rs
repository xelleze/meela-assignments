mod hello;

use poem::{
    EndpointExt, Route,
    endpoint::{StaticFileEndpoint, StaticFilesEndpoint},
    get,
};

use crate::error;

pub(crate) fn app() -> Route {
    let api = Route::new()
        .at("/hello/:name", get(hello::hello))
        .catch_all_error(error::response);

    Route::new()
        .nest("/api", api)
        .at("/favicon.ico", StaticFileEndpoint::new("www/favicon.ico"))
        .nest("/static/", StaticFilesEndpoint::new("www"))
        .at("*", StaticFileEndpoint::new("www/index.html"))
}
