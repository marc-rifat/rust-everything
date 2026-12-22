use crate::domain::decimal::Decimal;

#[derive(Default)]
pub struct Changes(Vec<String>);

impl Changes {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn rename(mut self, before: &str, after: &str) -> Self {
        if before != after {
            self.0.push(format!("renamed '{before}' → '{after}'"));
        }
        self
    }

    pub fn field(mut self, name: &str, before: &str, after: &str) -> Self {
        if before != after {
            self.0.push(format!("{name} {before} → {after}"));
        }
        self
    }

    pub fn amount(self, name: &str, before: Option<&Decimal>, after: Option<&Decimal>) -> Self {
        self.number(name, before, after, Decimal::money)
    }

    pub fn rate(self, name: &str, before: Option<&Decimal>, after: Option<&Decimal>) -> Self {
        self.number(name, before, after, Decimal::plain)
    }

    pub fn about(&self, subject: &str) -> String {
        if self.0.is_empty() {
            return format!("'{subject}': no changes");
        }
        let joined = self.0.join("; ");
        if joined.starts_with("renamed") {
            joined
        } else {
            format!("'{subject}': {joined}")
        }
    }

    fn number(
        mut self,
        name: &str,
        before: Option<&Decimal>,
        after: Option<&Decimal>,
        print: fn(&Decimal) -> String,
    ) -> Self {
        if before != after {
            let show = |value: Option<&Decimal>| value.map_or_else(|| "—".to_owned(), print);
            self.0
                .push(format!("{name} {} → {}", show(before), show(after)));
        }
        self
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn decimal(text: &str) -> Decimal {
        Decimal::parse(text).unwrap()
    }

    #[test]
    fn lists_only_the_fields_that_changed() {
        let detail = Changes::new()
            .rename("Water Bill", "Water Bill")
            .amount("amount", Some(&decimal("51.14")), Some(&decimal("60")))
            .field("category", "Utilities", "Insurance")
            .field("account", "Main", "Main");
        assert_eq!(
            detail.about("Water Bill"),
            "'Water Bill': amount 51.14 → 60.00; category Utilities → Insurance"
        );
    }

    #[test]
    fn a_rename_stands_on_its_own() {
        let detail = Changes::new()
            .rename("Main", "Hex")
            .field("type", "checking", "cash")
            .amount("balance", Some(&decimal("100.00")), Some(&decimal("1")));
        assert_eq!(
            detail.about("Hex"),
            "renamed 'Main' → 'Hex'; type checking → cash; balance 100.00 → 1.00"
        );
    }

    #[test]
    fn reports_no_changes() {
        let detail = Changes::new()
            .rename("Salary", "Salary")
            .amount("amount", Some(&decimal("3.05")), Some(&decimal("3.0500")))
            .rate("rate", None, None);
        assert_eq!(detail.about("Salary"), "'Salary': no changes");
    }

    #[test]
    fn rates_print_plainly_and_missing_values_as_a_dash() {
        let detail = Changes::new()
            .rate("rate", Some(&decimal("20.0000")), None)
            .amount("payment", None, Some(&decimal("100")))
            .rate("APY", Some(&decimal("4.5000")), Some(&decimal("5.25")));
        assert_eq!(
            detail.about("Car"),
            "'Car': rate 20 → —; payment — → 100.00; APY 4.5 → 5.25"
        );
    }
}
