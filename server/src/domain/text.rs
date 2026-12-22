use std::cmp::Ordering;

pub fn java_trim(value: &str) -> &str {
    value.trim_matches(|c: char| c <= ' ')
}

pub fn is_java_whitespace(c: char) -> bool {
    matches!(c, '\u{1C}'..='\u{1F}')
        || (c.is_whitespace() && !matches!(c, '\u{85}' | '\u{A0}' | '\u{2007}' | '\u{202F}'))
}

pub fn is_java_blank(value: &str) -> bool {
    value.chars().all(is_java_whitespace)
}

pub fn utf16_len(value: &str) -> usize {
    value.encode_utf16().count()
}

pub fn truncate_utf16(value: &str, max_units: usize) -> &str {
    let mut units = 0;
    for (index, c) in value.char_indices() {
        units += c.len_utf16();
        if units > max_units {
            return &value[..index];
        }
    }
    value
}

pub fn java_compare(a: &str, b: &str) -> Ordering {
    a.encode_utf16().cmp(b.encode_utf16())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn trim_strips_spaces_and_control_characters_only() {
        assert_eq!(java_trim(" \t Main\n "), "Main");
        assert_eq!(java_trim("\u{A0}Main\u{A0}"), "\u{A0}Main\u{A0}");
        assert_eq!(java_trim("   "), "");
    }

    #[test]
    fn blank_follows_java_whitespace() {
        assert!(is_java_blank(""));
        assert!(is_java_blank(" \t\u{2003}"));
        assert!(!is_java_blank("\u{A0}"));
        assert!(!is_java_blank(" x "));
    }

    #[test]
    fn truncation_counts_utf16_units_and_keeps_pairs_whole() {
        assert_eq!(truncate_utf16("abcdef", 3), "abc");
        assert_eq!(truncate_utf16("ab", 3), "ab");
        assert_eq!(truncate_utf16("a\u{1F600}b", 2), "a");
        assert_eq!(truncate_utf16("a\u{1F600}b", 3), "a\u{1F600}");
        assert_eq!(utf16_len("a\u{1F600}"), 3);
    }

    #[test]
    fn comparison_uses_utf16_order() {
        assert_eq!(java_compare("B", "a"), Ordering::Less);
        assert_eq!(java_compare("\u{FF5E}", "\u{1F600}"), Ordering::Greater);
    }
}
