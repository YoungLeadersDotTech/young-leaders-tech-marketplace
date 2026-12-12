"""The reader on JSX: closing and self-closing tags, apostrophes in text, and the code that is not JSX."""
from checks.lexer import blank

def test_jsx_closing_tags_do_not_start_a_regex():
    """A closing tag's slash does not start a regex that blanks the code after it."""
    code, bare = blank("<A>x</A><B>{e.viewport}</B>", jsx=True)
    assert "e.viewport" in bare

def test_an_apostrophe_in_jsx_text_does_not_start_a_string():
    """An apostrophe inside a word does not start a string that blanks the rest of the line."""
    code, bare = blank("<Text>Don't {e.viewport} here</Text>", jsx=True)
    assert "e.viewport" in bare

def test_a_regex_after_an_arrow_is_still_a_regex():
    """A regex literal returned by an arrow is still read as a regex."""
    code, bare = blank("const f = x => /['\"]/.test(x); const z = 1", jsx=True)
    assert "const z = 1" in bare

def test_self_closing_tags_after_expression_attributes_do_not_start_a_regex():
    """Two self-closing tags on one line leave the code between and after them readable."""
    code, bare = blank("<A b={x} /><B c={y} /> {e.viewport}", jsx=True)
    assert "e.viewport" in bare

def test_a_quote_after_a_name_is_a_string_outside_jsx():
    """In a .ts file a quote straight after a keyword still starts a string, so its braces are blanked."""
    code, bare = blank("function f() { return'{' }; const z = 1")
    assert bare.count("{") == bare.count("}")
    assert "const z = 1" in bare

def test_a_division_after_a_closing_brace_is_not_a_regex():
    """A slash after a closing brace never starts a regex that swallows the line."""
    code, bare = blank("const a = { b: 1 } / 2; const z = 1 // gone", jsx=True)
    assert "const z = 1" in bare and "gone" not in code
