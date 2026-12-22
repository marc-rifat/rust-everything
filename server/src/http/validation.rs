use std::sync::LazyLock;

use regex::Regex;
use serde::ser::SerializeMap;
use serde::{Serialize, Serializer};

use crate::domain::decimal::Decimal;
use crate::domain::text::{java_trim, utf16_len};

pub trait Validate {
    type Output;

    fn validate(self) -> Result<Self::Output, FieldErrors>;
}

#[derive(Debug, Clone, Default, PartialEq)]
pub struct FieldErrors(Vec<(&'static str, String)>);

impl FieldErrors {
    pub fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    pub fn reject(&mut self, field: &'static str, message: impl Into<String>) {
        if !self.0.iter().any(|(existing, _)| *existing == field) {
            self.0.push((field, message.into()));
        }
    }

    pub fn not_null<T>(&mut self, field: &'static str, value: &Option<T>) {
        if value.is_none() {
            self.reject(field, "must not be null");
        }
    }

    pub fn not_blank(&mut self, field: &'static str, value: &Option<String>) {
        if value
            .as_deref()
            .is_none_or(|text| java_trim(text).is_empty())
        {
            self.reject(field, "must not be blank");
        }
    }

    pub fn size(&mut self, field: &'static str, value: &Option<String>, min: usize, max: usize) {
        if let Some(text) = value {
            let length = utf16_len(text);
            if length < min || length > max {
                self.reject(field, format!("size must be between {min} and {max}"));
            }
        }
    }

    pub fn pattern(
        &mut self,
        field: &'static str,
        value: &Option<String>,
        pattern: &Regex,
        message: &str,
    ) {
        if value.as_deref().is_some_and(|text| !pattern.is_match(text)) {
            self.reject(field, message);
        }
    }

    pub fn email(&mut self, field: &'static str, value: &Option<String>) {
        if value.as_deref().is_some_and(|text| !is_email(text)) {
            self.reject(field, "must be a well-formed email address");
        }
    }

    pub fn positive(&mut self, field: &'static str, value: &Option<Decimal>) {
        if value.as_ref().is_some_and(|number| !number.is_positive()) {
            self.reject(field, "must be greater than 0");
        }
    }

    pub fn positive_or_zero(&mut self, field: &'static str, value: &Option<Decimal>) {
        if value.as_ref().is_some_and(Decimal::is_negative) {
            self.reject(field, "must be greater than or equal to 0");
        }
    }

    pub fn digits(
        &mut self,
        field: &'static str,
        value: &Option<Decimal>,
        integer: i64,
        fraction: i64,
    ) {
        if value.as_ref().is_some_and(|number| {
            number.integer_digits() > integer || number.fraction_digits() > fraction
        }) {
            self.reject(
                field,
                format!("must be at most {integer} digits with up to {fraction} decimal places"),
            );
        }
    }
}

impl Serialize for FieldErrors {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        let mut map = serializer.serialize_map(Some(self.0.len()))?;
        for (field, message) in &self.0 {
            map.serialize_entry(field, message)?;
        }
        map.end()
    }
}

const LOCAL_ATOM: &str = r"[a-z0-9!#$%&'*+/=?^_`{|}~\x{0080}-\x{FFFF}-]";
const LOCAL_QUOTED_ATOM: &str =
    r#"(?:[a-z0-9!#$%&'*.(),<>\[\]:;  @+/=?^_`{|}~\x{0080}-\x{FFFF}-]|\\\\|\\")"#;
const DOMAIN_CHAR: &str = r"[a-z\x{0080}-\x{FFFF}0-9!#$%&'*+/=?^_`{|}~]";

static EMAIL_LOCAL_PART: LazyLock<Regex> = LazyLock::new(|| {
    let part = format!(r#"(?:{LOCAL_ATOM}+|"{LOCAL_QUOTED_ATOM}+")"#);
    Regex::new(&format!(r"(?i)^{part}(?:\.{part})*$")).expect("valid email local-part pattern")
});

static EMAIL_DOMAIN: LazyLock<Regex> = LazyLock::new(|| {
    let label = format!("(?:{DOMAIN_CHAR}-*)*{DOMAIN_CHAR}+");
    let domain = format!(r"{label}+(?:\.{label}+)*");
    let ipv4 = r"\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\]";
    let ipv6 = r"\[IPv6:[0-9a-f:.]+\]";
    Regex::new(&format!("(?i)^(?:{domain}|{ipv4}|{ipv6})$")).expect("valid email domain pattern")
});

pub fn is_email(value: &str) -> bool {
    if value.is_empty() {
        return true;
    }
    let Some((local, domain)) = value.rsplit_once('@') else {
        return false;
    };
    utf16_len(local) <= 64
        && EMAIL_LOCAL_PART.is_match(local)
        && !domain.ends_with('.')
        && utf16_len(domain) <= 255
        && domain.split('.').all(|label| utf16_len(label) <= 63)
        && EMAIL_DOMAIN.is_match(domain)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn decimal(text: &str) -> Option<Decimal> {
        Decimal::parse(text)
    }

    fn messages(errors: &FieldErrors) -> String {
        serde_json::to_string(errors).unwrap()
    }

    #[test]
    fn keeps_the_first_message_per_field_in_order() {
        let mut errors = FieldErrors::default();
        errors.not_blank("currency", &Some(String::new()));
        errors.size("currency", &Some(String::new()), 3, 3);
        errors.not_null::<i64>("type", &None);
        assert_eq!(
            messages(&errors),
            r#"{"currency":"must not be blank","type":"must not be null"}"#
        );
    }

    #[test]
    fn blank_means_only_spaces_and_control_characters() {
        let mut errors = FieldErrors::default();
        errors.not_blank("a", &None);
        errors.not_blank("b", &Some(" \t\n".to_owned()));
        errors.not_blank("c", &Some(" x ".to_owned()));
        assert_eq!(
            messages(&errors),
            r#"{"a":"must not be blank","b":"must not be blank"}"#
        );
    }

    #[test]
    fn size_counts_utf16_units_and_ignores_null() {
        let mut errors = FieldErrors::default();
        errors.size("a", &None, 8, 100);
        errors.size("b", &Some("short".to_owned()), 8, 100);
        errors.size("c", &Some("\u{1F600}\u{1F600}".to_owned()), 0, 3);
        assert_eq!(
            messages(&errors),
            r#"{"b":"size must be between 8 and 100","c":"size must be between 0 and 3"}"#
        );
    }

    #[test]
    fn number_rules_ignore_null_and_report_the_java_messages() {
        let mut errors = FieldErrors::default();
        errors.positive("none", &None);
        errors.positive("zero", &decimal("0"));
        errors.positive("minus", &decimal("-1"));
        errors.positive("plus", &decimal("0.01"));
        errors.positive_or_zero("zero_ok", &decimal("0.0000"));
        errors.positive_or_zero("below", &decimal("-0.1"));
        errors.digits("precise", &decimal("1.005"), 17, 2);
        errors.digits("long", &decimal("123456789012345678"), 17, 2);
        errors.digits("fits", &decimal("12345678901234567.89"), 17, 2);
        errors.digits("rate", &decimal("1000"), 3, 4);
        assert_eq!(
            messages(&errors),
            concat!(
                r#"{"zero":"must be greater than 0","minus":"must be greater than 0","#,
                r#""below":"must be greater than or equal to 0","#,
                r#""precise":"must be at most 17 digits with up to 2 decimal places","#,
                r#""long":"must be at most 17 digits with up to 2 decimal places","#,
                r#""rate":"must be at most 3 digits with up to 4 decimal places"}"#
            )
        );
    }

    #[test]
    fn email_follows_the_hibernate_validator_rules() {
        for valid in [
            "",
            "a@b.co",
            "a@b",
            "first.last+tag@sub.example.com",
            "x@[127.0.0.1]",
            "\"a b\"@example.com",
            "A@B.CO",
        ] {
            assert!(is_email(valid), "{valid}");
        }
        for invalid in [
            "plain", "@b.co", "a@", " a@b.co", "a@b.co ", "a b@c.d", "a@b..c", "a@b.", "a@-b",
            "a..b@c.d", ".a@b.c",
        ] {
            assert!(!is_email(invalid), "{invalid}");
        }
        assert!(!is_email(&format!("{}@b.co", "a".repeat(65))));
        assert!(is_email(&format!("{}@b.co", "a".repeat(64))));
    }
}
