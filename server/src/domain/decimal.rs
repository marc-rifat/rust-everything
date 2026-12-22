use std::ops::Sub;
use std::str::FromStr;
use std::sync::Arc;

use bigdecimal::num_bigint::Sign;
use bigdecimal::{BigDecimal, RoundingMode};
use sea_orm::sea_query::{self, ArrayType, ColumnType, Nullable, Value, ValueTypeErr};
use sea_orm::{ColIdx, DbErr, QueryResult, RuntimeErr, TryGetError, TryGetable};
use serde::{Serialize, Serializer};
use serde_json::value::RawValue;
use sqlx::error::BoxDynError;
use sqlx::postgres::{PgTypeInfo, PgValueFormat, PgValueRef};
use sqlx::{Decode, Postgres, Row, Type};

#[derive(Debug, Clone, PartialEq)]
pub struct Decimal(BigDecimal);

impl Decimal {
    pub fn zero() -> Self {
        Self(BigDecimal::from(0))
    }

    pub fn parse(text: &str) -> Option<Self> {
        if !is_java_decimal_literal(text) {
            return None;
        }
        BigDecimal::from_str(text).ok().map(Self)
    }

    pub fn is_positive(&self) -> bool {
        self.0.sign() == Sign::Plus
    }

    pub fn is_negative(&self) -> bool {
        self.0.sign() == Sign::Minus
    }

    pub fn integer_digits(&self) -> i64 {
        i64::try_from(self.0.digits())
            .unwrap_or(i64::MAX)
            .saturating_sub(self.0.fractional_digit_count())
    }

    pub fn fraction_digits(&self) -> i64 {
        self.0.fractional_digit_count().max(0)
    }

    pub fn java_string(&self) -> String {
        let (unscaled, scale) = self.0.as_bigint_and_exponent();
        let digits = unscaled.magnitude().to_string();
        let adjusted = i64::try_from(digits.len()).unwrap_or(i64::MAX) - 1 - scale;
        let body = if scale == 0 {
            digits
        } else if scale > 0 && adjusted >= -6 {
            with_decimal_point(&digits, scale)
        } else {
            scientific(&digits, adjusted)
        };
        signed(unscaled.sign(), body)
    }

    pub fn money(&self) -> String {
        plain_string(&self.0.with_scale_round(2, RoundingMode::HalfUp))
    }

    pub fn plain(&self) -> String {
        plain_string(&self.0.normalized())
    }
}

impl Sub for &Decimal {
    type Output = Decimal;

    fn sub(self, other: &Decimal) -> Decimal {
        Decimal(&self.0 - &other.0)
    }
}

impl Serialize for Decimal {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        RawValue::from_string(self.java_string())
            .map_err(serde::ser::Error::custom)?
            .serialize(serializer)
    }
}

impl Type<Postgres> for Decimal {
    fn type_info() -> PgTypeInfo {
        <BigDecimal as Type<Postgres>>::type_info()
    }
}

impl<'r> Decode<'r, Postgres> for Decimal {
    fn decode(value: PgValueRef<'r>) -> Result<Self, BoxDynError> {
        let display_scale = match value.format() {
            PgValueFormat::Binary => value
                .as_bytes()?
                .get(6..8)
                .map(|bytes| i64::from(i16::from_be_bytes([bytes[0], bytes[1]]))),
            PgValueFormat::Text => None,
        };
        let number = BigDecimal::decode(value)?;
        Ok(Self(match display_scale {
            Some(scale) => number.with_scale(scale),
            None => number,
        }))
    }
}

impl From<Decimal> for Value {
    fn from(value: Decimal) -> Self {
        value.0.into()
    }
}

impl sea_query::ValueType for Decimal {
    fn try_from(value: Value) -> Result<Self, ValueTypeErr> {
        <BigDecimal as sea_query::ValueType>::try_from(value).map(Self)
    }

    fn type_name() -> String {
        "Decimal".to_owned()
    }

    fn array_type() -> ArrayType {
        <BigDecimal as sea_query::ValueType>::array_type()
    }

    fn column_type() -> ColumnType {
        <BigDecimal as sea_query::ValueType>::column_type()
    }
}

impl Nullable for Decimal {
    fn null() -> Value {
        <BigDecimal as Nullable>::null()
    }
}

impl TryGetable for Decimal {
    fn try_get_by<I: ColIdx>(result: &QueryResult, index: I) -> Result<Self, TryGetError> {
        let row = result.try_as_pg_row().ok_or_else(|| {
            TryGetError::DbErr(DbErr::Type(
                "decimals are read from PostgreSQL rows".to_owned(),
            ))
        })?;
        row.try_get::<Option<Self>, _>(index.as_sqlx_postgres_index())
            .map_err(|error| {
                TryGetError::DbErr(DbErr::Query(RuntimeErr::SqlxError(Arc::new(error))))
            })?
            .ok_or_else(|| TryGetError::Null(format!("{index:?}")))
    }
}

fn is_java_decimal_literal(text: &str) -> bool {
    let unsigned = text.strip_prefix(['+', '-']).unwrap_or(text);
    let (mantissa, exponent) = match unsigned.split_once(['e', 'E']) {
        Some((mantissa, exponent)) => (mantissa, Some(exponent)),
        None => (unsigned, None),
    };
    let (integer, fraction) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    let all_digits = |part: &str| part.bytes().all(|b| b.is_ascii_digit());
    let exponent_ok = exponent.is_none_or(|exponent| {
        let digits = exponent.strip_prefix(['+', '-']).unwrap_or(exponent);
        !digits.is_empty() && all_digits(digits)
    });
    (!integer.is_empty() || !fraction.is_empty())
        && all_digits(integer)
        && all_digits(fraction)
        && exponent_ok
}

fn plain_string(value: &BigDecimal) -> String {
    let (unscaled, scale) = value.as_bigint_and_exponent();
    let digits = unscaled.magnitude().to_string();
    let body = if scale > 0 {
        with_decimal_point(&digits, scale)
    } else if unscaled.sign() == Sign::NoSign {
        digits
    } else {
        let zeros = usize::try_from(-scale).unwrap_or(0);
        format!("{digits}{}", "0".repeat(zeros))
    };
    signed(unscaled.sign(), body)
}

fn with_decimal_point(digits: &str, scale: i64) -> String {
    let scale = usize::try_from(scale).unwrap_or(0);
    if digits.len() > scale {
        let (integer, fraction) = digits.split_at(digits.len() - scale);
        format!("{integer}.{fraction}")
    } else {
        format!("0.{}{digits}", "0".repeat(scale - digits.len()))
    }
}

fn scientific(digits: &str, adjusted: i64) -> String {
    let (first, rest) = digits.split_at(1);
    let mut text = first.to_owned();
    if !rest.is_empty() {
        text.push('.');
        text.push_str(rest);
    }
    if adjusted != 0 {
        text.push('E');
        if adjusted > 0 {
            text.push('+');
        }
        text.push_str(&adjusted.to_string());
    }
    text
}

fn signed(sign: Sign, body: String) -> String {
    if sign == Sign::Minus {
        format!("-{body}")
    } else {
        body
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn decimal(text: &str) -> Decimal {
        Decimal::parse(text).unwrap()
    }

    #[test]
    fn java_string_keeps_the_scale_it_was_given() {
        for text in [
            "100", "12.5", "0.10", "1000.00", "-7.50", "0", "0.00", "0.000001",
        ] {
            assert_eq!(decimal(text).java_string(), text);
        }
    }

    #[test]
    fn java_string_switches_to_scientific_notation_like_big_decimal() {
        assert_eq!(decimal("1E+3").java_string(), "1E+3");
        assert_eq!(decimal("1e3").java_string(), "1E+3");
        assert_eq!(decimal("12e3").java_string(), "1.2E+4");
        assert_eq!(decimal("0.0000001").java_string(), "1E-7");
        assert_eq!(decimal("-0.00000012").java_string(), "-1.2E-7");
    }

    #[test]
    fn money_always_prints_two_decimals_rounding_half_up() {
        assert_eq!(decimal("100").money(), "100.00");
        assert_eq!(decimal("1E+3").money(), "1000.00");
        assert_eq!(decimal("51.145").money(), "51.15");
        assert_eq!(decimal("-0.005").money(), "-0.01");
        assert_eq!(decimal("0.004").money(), "0.00");
    }

    #[test]
    fn plain_drops_trailing_zeros() {
        assert_eq!(decimal("20.0000").plain(), "20");
        assert_eq!(decimal("5.2500").plain(), "5.25");
        assert_eq!(decimal("0.0000").plain(), "0");
        assert_eq!(decimal("100").plain(), "100");
    }

    #[test]
    fn parse_accepts_only_what_big_decimal_accepts() {
        for text in ["1", "+1", "-1.5", ".5", "1.", "1e2", "1E-2"] {
            assert!(Decimal::parse(text).is_some(), "{text}");
        }
        for text in [
            "", "abc", "1 ", " 1", "1_000", "0x10", "NaN", "1e", ".", "--1", "1.2.3",
        ] {
            assert!(Decimal::parse(text).is_none(), "{text}");
        }
    }

    #[test]
    fn digit_counts_match_the_digits_constraint() {
        assert_eq!(
            (
                decimal("123.45").integer_digits(),
                decimal("123.45").fraction_digits()
            ),
            (3, 2)
        );
        assert_eq!(
            (
                decimal("0.05").integer_digits(),
                decimal("0.05").fraction_digits()
            ),
            (-1, 2)
        );
        assert_eq!(
            (
                decimal("1E+3").integer_digits(),
                decimal("1E+3").fraction_digits()
            ),
            (4, 0)
        );
        assert_eq!(decimal("123456789012345678").integer_digits(), 18);
        for text in ["1E+9223372036854775807", "1E+9223372036854775808"] {
            assert_eq!(decimal(text).integer_digits(), i64::MAX, "{text}");
        }
    }

    #[test]
    fn subtraction_keeps_the_larger_scale() {
        assert_eq!(
            (&Decimal::zero() - &decimal("10.00")).java_string(),
            "-10.00"
        );
        assert_eq!(
            (&decimal("5000.00") - &Decimal::zero()).java_string(),
            "5000.00"
        );
        assert_eq!(
            (&decimal("10.00") - &decimal("10.00")).java_string(),
            "0.00"
        );
        assert_eq!((&Decimal::zero() - &Decimal::zero()).java_string(), "0");
    }

    #[test]
    fn equality_ignores_scale() {
        assert_eq!(decimal("3.05"), decimal("3.0500"));
        assert_ne!(decimal("3.05"), decimal("3.06"));
    }

    #[test]
    fn serializes_as_a_bare_json_number() {
        assert_eq!(serde_json::to_string(&decimal("0.10")).unwrap(), "0.10");
        assert_eq!(serde_json::to_string(&decimal("1E+3")).unwrap(), "1E+3");
    }
}
