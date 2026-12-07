mod forms;
mod hello;
mod submissions;

use poem::{
    Endpoint, EndpointExt, Request, Route,
    endpoint::{StaticFileEndpoint, StaticFilesEndpoint},
    get,
    http::header,
    middleware::SetHeader,
    patch, post,
};

use crate::error;

async fn limit_json_body(mut request: Request) -> poem::Result<Request> {
    const MAX_JSON_BYTES: usize = 1024 * 1024;
    let bytes = request.take_body().into_bytes_limit(MAX_JSON_BYTES).await?;
    request.set_body(bytes);
    Ok(request)
}

pub fn app() -> impl Endpoint {
    let submissions = Route::new()
        .at("/", post(submissions::create.before(limit_json_body)))
        .at(
            "/:id",
            get(submissions::detail).patch(submissions::save.before(limit_json_body)),
        )
        .at(
            "/:id/email",
            patch(submissions::set_email.before(limit_json_body)),
        )
        .at("/:id/complete", post(submissions::complete))
        .catch_all_error(error::response)
        .with(SetHeader::new().overriding(header::CACHE_CONTROL, "no-store"));

    let api = Route::new()
        .at("/hello/:name", get(hello::hello))
        .at("/forms", get(forms::list))
        .at("/forms/:id", get(forms::detail))
        .nest("/submissions", submissions)
        .catch_all_error(error::response);

    Route::new()
        .nest("/api", api)
        .at("/favicon.ico", StaticFileEndpoint::new("www/favicon.ico"))
        .nest("/static/", StaticFilesEndpoint::new("www"))
        .at("*", StaticFileEndpoint::new("www/index.html"))
        // Resume URLs contain the submission UUID; keep it out of Referer headers.
        .with(SetHeader::new().overriding(header::REFERRER_POLICY, "no-referrer"))
}
