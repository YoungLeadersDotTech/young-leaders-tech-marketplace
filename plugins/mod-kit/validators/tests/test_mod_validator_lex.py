"""The source reader blanks comments and string contents without moving a character."""
import mod_validator_support  # noqa: F401  (puts the validators folder on sys.path)
from checks.lexer import balanced_end, blank, enclosing_braces, line_of

def test_a_line_comment_is_blanked_in_both_views():
    """A line comment is blanked in both views."""
    code, bare = blank("const a = 1 // flow-tools\nconst b = 2\n")
    assert "flow-tools" not in code and "flow-tools" not in bare
    assert code.count("\n") == 2 and len(code) == len("const a = 1 // flow-tools\nconst b = 2\n")

def test_a_block_comment_is_blanked_and_keeps_its_newlines():
    """A block comment is blanked and keeps its newlines."""
    src = "a /* x\ny */ b"
    code, bare = blank(src)
    assert "x" not in code.replace("a", "").replace("b", "")
    assert code.count("\n") == 1 and len(code) == len(src)

def test_string_contents_stay_in_code_and_go_from_bare():
    """String contents stay in code and go from bare."""
    code, bare = blank("const s = 'flow-tools'")
    assert "flow-tools" in code
    assert "flow-tools" not in bare
    assert "''" in bare.replace(" ", "")

def test_comment_markers_inside_a_string_are_not_comments():
    """Comment markers inside a string are not comments."""
    code, bare = blank("const u = 'https://x.test/a' + 1")
    assert "https://x.test/a" in code
    assert "+ 1" in code

def test_an_escaped_quote_does_not_end_a_string():
    """An escaped quote does not end a string."""
    code, bare = blank("const s = 'it\\'s flow-tools'; const t = 2")
    assert "flow-tools" in code
    assert "const t = 2" in bare

def test_a_template_keeps_its_expressions_as_code_and_blanks_its_text():
    """A template keeps its expressions as code and blanks its text."""
    code, bare = blank("const s = `hello ${a.b('x')} world`")
    assert "a.b(" in bare
    assert "hello" not in bare and "world" not in bare
    assert "hello" in code

def test_nested_templates():
    """Nested templates."""
    code, bare = blank("const s = `a ${ `b ${c}` } d`; const z = 1")
    assert "const z = 1" in bare
    assert "c" in bare

def test_a_regex_with_a_quote_does_not_start_a_string():
    """A regex with a quote does not start a string."""
    code, bare = blank("const r = /['\"]/g; const z = 1 // end")
    assert "const z = 1" in bare
    assert "end" not in code

def test_division_is_not_a_regex():
    """Division is not a regex."""
    code, bare = blank("const a = b / c; const d = e / f // gone")
    assert "gone" not in code
    assert "const d = e / f" in bare

def test_line_of_counts_from_one():
    """Line of counts from one."""
    text = "a\nb\nc"
    assert line_of(text, 0) == 1
    assert line_of(text, 2) == 2
    assert line_of(text, 4) == 3

def test_enclosing_braces_finds_the_innermost_object():
    """Enclosing braces finds the innermost object."""
    bare = "x = { a: 1, b: { c: 2, isPlaced: false }, d: 3 }"
    at = bare.index("isPlaced")
    start, end = enclosing_braces(bare, at)
    assert bare[start:end + 1] == "{ c: 2, isPlaced: false }"

def test_balanced_end_skips_nested_braces():
    """Balanced end skips nested braces."""
    bare = "{ a { b } c } d"
    assert balanced_end(bare, 0) == bare.index("} d")

