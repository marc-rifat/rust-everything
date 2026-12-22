use sea_orm::entity::prelude::*;

macro_rules! string_enum {
    ($name:ident { $($variant:ident => $text:literal),+ $(,)? }) => {
        #[derive(Debug, Clone, Copy, PartialEq, Eq, EnumIter, DeriveActiveEnum)]
        #[sea_orm(rs_type = "String", db_type = "String(StringLen::None)")]
        pub enum $name {
            $(
                #[sea_orm(string_value = $text)]
                $variant
            ),+
        }

        impl $name {
            pub const VALUES: &'static [Self] = &[$(Self::$variant),+];

            pub fn name(self) -> &'static str {
                match self {
                    $(Self::$variant => $text),+
                }
            }

            pub fn from_name(name: &str) -> Option<Self> {
                Self::VALUES.iter().copied().find(|value| value.name() == name)
            }

            pub fn lower(self) -> String {
                self.name().to_lowercase().replace('_', " ")
            }
        }

        impl serde::Serialize for $name {
            fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
                serializer.serialize_str(self.name())
            }
        }

        impl<'de> serde::Deserialize<'de> for $name {
            fn deserialize<D: serde::Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
                use serde::de::Error;
                let value = serde_json::Value::deserialize(deserializer)?;
                let found = match &value {
                    serde_json::Value::String(name) => Self::from_name(name),
                    serde_json::Value::Number(ordinal) => ordinal
                        .as_u64()
                        .and_then(|ordinal| usize::try_from(ordinal).ok())
                        .and_then(|ordinal| Self::VALUES.get(ordinal).copied()),
                    _ => None,
                };
                found.ok_or_else(|| {
                    D::Error::custom(format!(
                        "{value} is not one of the values accepted for {}",
                        stringify!($name)
                    ))
                })
            }
        }
    };
}

string_enum!(AccountType {
    Checking => "CHECKING",
    Savings => "SAVINGS",
    Cash => "CASH",
    Credit => "CREDIT",
});

string_enum!(CategoryType {
    Income => "INCOME",
    Expense => "EXPENSE",
});

string_enum!(TargetType {
    Savings => "SAVINGS",
    LoanPayoff => "LOAN_PAYOFF",
});

string_enum!(AuditAction {
    Created => "CREATED",
    Updated => "UPDATED",
    Deleted => "DELETED",
    Login => "LOGIN",
    Logout => "LOGOUT",
});

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lower_reads_like_prose() {
        assert_eq!(AccountType::Checking.lower(), "checking");
        assert_eq!(TargetType::LoanPayoff.lower(), "loan payoff");
    }

    #[test]
    fn deserializes_from_the_exact_name_or_the_ordinal() {
        assert_eq!(
            serde_json::from_str::<AccountType>("\"CASH\"").unwrap(),
            AccountType::Cash
        );
        assert_eq!(
            serde_json::from_str::<AccountType>("0").unwrap(),
            AccountType::Checking
        );
        assert!(serde_json::from_str::<AccountType>("\"cash\"").is_err());
        assert!(serde_json::from_str::<AccountType>("\"\"").is_err());
        assert!(serde_json::from_str::<AccountType>("4").is_err());
        assert!(serde_json::from_str::<AccountType>("1.0").is_err());
        assert!(serde_json::from_str::<AccountType>("true").is_err());
    }

    #[test]
    fn serializes_as_the_name() {
        assert_eq!(
            serde_json::to_string(&TargetType::LoanPayoff).unwrap(),
            "\"LOAN_PAYOFF\""
        );
    }
}
