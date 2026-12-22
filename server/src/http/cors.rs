use std::sync::Arc;

use axum::body::Body;
use axum::extract::{Request, State};
use axum::http::header::{
    ACCESS_CONTROL_ALLOW_HEADERS, ACCESS_CONTROL_ALLOW_METHODS, ACCESS_CONTROL_ALLOW_ORIGIN,
    ACCESS_CONTROL_MAX_AGE, ACCESS_CONTROL_REQUEST_HEADERS, ACCESS_CONTROL_REQUEST_METHOD, HOST,
    ORIGIN, VARY,
};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, Uri};
use axum::middleware::Next;
use axum::response::Response;

const ALLOWED_METHODS: [&str; 5] = ["GET", "POST", "PUT", "DELETE", "OPTIONS"];
const MAX_AGE_SECONDS: &str = "1800";

pub async fn apply(
    State(allowed_origins): State<Arc<[HeaderValue]>>,
    request: Request,
    next: Next,
) -> Response {
    let path = request.uri().path();
    if path != "/api" && !path.starts_with("/api/") {
        return next.run(request).await;
    }

    let headers = request.headers();
    let cross_origin = headers
        .get(ORIGIN)
        .filter(|origin| !is_same_origin(origin, headers))
        .cloned();
    let mut response = match cross_origin {
        None => next.run(request).await,
        Some(origin) if !is_allowed(&allowed_origins, &origin) => rejected(),
        Some(origin) => {
            let preflight_method = headers
                .get(ACCESS_CONTROL_REQUEST_METHOD)
                .filter(|_| request.method() == Method::OPTIONS);
            let answered = match preflight_method {
                Some(method) => preflight(method, headers),
                None => Some(next.run(request).await),
            };
            match answered {
                Some(mut response) => {
                    response
                        .headers_mut()
                        .insert(ACCESS_CONTROL_ALLOW_ORIGIN, origin);
                    response
                }
                None => rejected(),
            }
        }
    };

    for name in [
        ORIGIN,
        ACCESS_CONTROL_REQUEST_METHOD,
        ACCESS_CONTROL_REQUEST_HEADERS,
    ] {
        response.headers_mut().append(VARY, name.into());
    }
    response
}

fn preflight(requested_method: &HeaderValue, headers: &HeaderMap) -> Option<Response> {
    let method = requested_method.to_str().ok()?;
    if !ALLOWED_METHODS.contains(&method) {
        return None;
    }
    let mut response = Response::new(Body::empty());
    let response_headers = response.headers_mut();
    response_headers.insert(
        ACCESS_CONTROL_ALLOW_METHODS,
        HeaderValue::from_static("GET,POST,PUT,DELETE,OPTIONS"),
    );
    let requested_headers: Vec<&str> = headers
        .get_all(ACCESS_CONTROL_REQUEST_HEADERS)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(','))
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .collect();
    if let Ok(value) = HeaderValue::from_str(&requested_headers.join(", "))
        && !requested_headers.is_empty()
    {
        response_headers.insert(ACCESS_CONTROL_ALLOW_HEADERS, value);
    }
    response_headers.insert(
        ACCESS_CONTROL_MAX_AGE,
        HeaderValue::from_static(MAX_AGE_SECONDS),
    );
    Some(response)
}

fn rejected() -> Response {
    let mut response = Response::new(Body::from("Invalid CORS request"));
    *response.status_mut() = StatusCode::FORBIDDEN;
    response
}

fn is_allowed(allowed_origins: &[HeaderValue], origin: &HeaderValue) -> bool {
    let Ok(origin) = origin.to_str() else {
        return false;
    };
    let origin = origin.strip_suffix('/').unwrap_or(origin);
    allowed_origins
        .iter()
        .filter_map(|allowed| allowed.to_str().ok())
        .any(|allowed| allowed.eq_ignore_ascii_case(origin))
}

fn is_same_origin(origin: &HeaderValue, headers: &HeaderMap) -> bool {
    let Some(origin) = origin
        .to_str()
        .ok()
        .and_then(|text| text.parse::<Uri>().ok())
    else {
        return false;
    };
    let (Some(origin_scheme), Some(origin_host)) = (origin.scheme_str(), origin.host()) else {
        return false;
    };
    let origin_port = origin.port_u16().or_else(|| default_port(origin_scheme));

    let header = |name: &str| headers.get(name).and_then(|value| value.to_str().ok());
    let forwarded_proto = header("x-forwarded-proto");
    let scheme = match forwarded_proto {
        Some(value)
            if value
                .split(',')
                .all(|proto| proto.trim().eq_ignore_ascii_case("https")) =>
        {
            "https"
        }
        _ => "http",
    };
    let host_header = headers.get(HOST).and_then(|value| value.to_str().ok());
    let (host, host_port) = match host_header.map(split_host_port) {
        Some((host, port)) => (Some(host), port),
        None => (None, None),
    };
    let host = header("x-forwarded-host")
        .map(|value| split_host_port(value).0)
        .or(host);
    let port = if forwarded_proto.is_some() {
        header("x-forwarded-port")
            .and_then(|value| value.trim().parse().ok())
            .or_else(|| default_port(scheme))
    } else {
        host_port.or(Some(80))
    };

    origin_scheme == scheme && Some(origin_host) == host && origin_port == port
}

fn split_host_port(value: &str) -> (&str, Option<u16>) {
    match value.rsplit_once(':') {
        Some((host, port)) if !port.contains(']') => (host, port.parse().ok()),
        _ => (value, None),
    }
}

fn default_port(scheme: &str) -> Option<u16> {
    match scheme {
        "http" | "ws" => Some(80),
        "https" | "wss" => Some(443),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn same_origin(origin: &str, request_headers: &[(&'static str, &'static str)]) -> bool {
        let mut headers = HeaderMap::new();
        for (name, value) in request_headers {
            headers.insert(*name, HeaderValue::from_static(value));
        }
        is_same_origin(&HeaderValue::from_str(origin).unwrap(), &headers)
    }

    #[test]
    fn compares_scheme_host_and_port_with_the_request() {
        assert!(same_origin(
            "http://127.0.0.1:18080",
            &[("host", "127.0.0.1:18080")]
        ));
        assert!(same_origin(
            "http://app.example",
            &[("host", "app.example:80")]
        ));
        assert!(same_origin("http://client", &[("host", "client")]));
        assert!(!same_origin(
            "http://APP.example",
            &[("host", "app.example")]
        ));
        assert!(!same_origin(
            "http://evil.example",
            &[("host", "app.example")]
        ));
        assert!(!same_origin("null", &[("host", "app.example")]));
    }

    #[test]
    fn trusts_the_forwarded_headers_a_reverse_proxy_sets() {
        let host = ("host", "ledgerline.example");
        let https = ("x-forwarded-proto", "https");
        assert!(!same_origin("https://ledgerline.example", &[host]));
        assert!(same_origin("https://ledgerline.example", &[host, https]));
        assert!(same_origin(
            "https://ledgerline.example",
            &[
                ("host", "client"),
                https,
                ("x-forwarded-host", "ledgerline.example")
            ]
        ));
        assert!(!same_origin(
            "https://app.example:8443",
            &[("host", "app.example:8443"), https]
        ));
        assert!(same_origin(
            "https://app.example:8443",
            &[("host", "app.example"), https, ("x-forwarded-port", "8443")]
        ));
        assert!(same_origin(
            "http://app.example",
            &[
                ("host", "app.example"),
                ("x-forwarded-proto", "http, https")
            ]
        ));
        assert!(same_origin(
            "https://app.example",
            &[
                ("host", "app.example"),
                ("x-forwarded-proto", "https, https")
            ]
        ));
    }

    #[test]
    fn allowed_origins_match_without_case_or_a_trailing_slash() {
        let allowed = [HeaderValue::from_static("http://localhost:4200")];
        assert!(is_allowed(
            &allowed,
            &HeaderValue::from_static("http://localhost:4200")
        ));
        assert!(is_allowed(
            &allowed,
            &HeaderValue::from_static("HTTP://LOCALHOST:4200/")
        ));
        assert!(!is_allowed(
            &allowed,
            &HeaderValue::from_static("http://localhost:4201")
        ));
    }
}
