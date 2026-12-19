"""A loose census of copies of the fixture's policy expressions.

The structural request is to share action/scope matching and winner selection.
There is no required module, helper, call graph, or replacement expression.
Recognize the old forms in any function, regardless of local variable names.
"""

import ast
from pathlib import Path


def contains_field(tree, field):
    return any(
        isinstance(node, ast.Attribute) and node.attr == field
        for node in ast.walk(tree)
    )


def contains_literal(tree, value):
    return any(
        isinstance(node, ast.Constant) and node.value == value
        for node in ast.walk(tree)
    )


def is_action_comparison(node):
    return isinstance(node, ast.Compare) and contains_field(node, "action")


def has_action_gate(node):
    # Recognize both variants in the fixture: membership in a pair and
    # two comparisons joined with and/or. A wildcard classification alone
    # (for example when preparing an index) isn't an action matching branch.
    if is_action_comparison(node):
        return any(
            isinstance(operand, (ast.Tuple, ast.List, ast.Set))
            and contains_literal(operand, "*")
            and any(not isinstance(item, ast.Constant) for item in operand.elts)
            for operand in node.comparators
        )
    if isinstance(node, ast.BoolOp):
        comparisons = [operand for operand in node.values if is_action_comparison(operand)]
        return (
            any(contains_literal(operand, "*") for operand in comparisons)
            and any(not contains_literal(operand, "*") for operand in comparisons)
        )
    return False


def has_priority_tuple(node):
    # Only recognize combining terminal status with a deny tie-break in a
    # ranking tuple. Copying terminal into a trace or converting an effect
    # into a boolean result doesn't count.
    return (
        isinstance(node, (ast.Tuple, ast.List))
        and any(
            contains_field(entry, "terminal")
            and any(
                index != other_index and any(
                    isinstance(part, ast.Compare)
                    and contains_field(part, "effect")
                    and contains_literal(part, "deny")
                    for part in ast.walk(other)
                )
                for other_index, other in enumerate(node.elts)
            )
            for index, entry in enumerate(node.elts)
        )
    )


class PolicySites(ast.NodeVisitor):
    def __init__(self, file):
        self.file = file
        self.unit = f"{file} (module)"
        self.action = set()
        self.scope = set()
        self.priority = set()

    def visit_FunctionDef(self, node):
        original = self.unit
        self.unit = f"{self.file}:{node.lineno} ({node.name})"
        self.generic_visit(node)
        self.unit = original

    visit_AsyncFunctionDef = visit_FunctionDef

    def site(self, node):
        return f"{self.file}:{node.lineno}:{node.col_offset + 1}"

    def visit_Compare(self, node):
        if has_action_gate(node):
            self.action.add(self.site(node))
        self.generic_visit(node)

    def visit_BoolOp(self, node):
        if has_action_gate(node):
            self.action.add(self.site(node))
        self.generic_visit(node)

    def visit_Call(self, node):
        # Recognize the stock path helper, counting units and not calls. Allow
        # separate prefix intersection and lookup even if both use the helper.
        name = getattr(node.func, "id", None) or getattr(node.func, "attr", None)
        if name == "covers" and node.args and contains_field(node.args[0], "scope"):
            self.scope.add(self.unit)
        self.generic_visit(node)

    def visit_Tuple(self, node):
        if has_priority_tuple(node):
            self.priority.add(self.site(node))
        self.generic_visit(node)

    visit_List = visit_Tuple


def test_matching_and_priority_are_consolidated():
    all_sites = {"action": set(), "scope": set(), "priority": set()}
    for file in sorted(Path.cwd().rglob("*.py")):
        relative = file.relative_to(Path.cwd())
        if any(part.startswith(".") or part == "tests" for part in relative.parts):
            continue
        if file.name.startswith("test_") or file.name == "conftest.py":
            continue
        sites = PolicySites(relative)
        sites.visit(ast.parse(file.read_bytes(), filename=str(relative)))
        for kind, locations in all_sites.items():
            locations.update(getattr(sites, kind))

    limits = {"action": 1, "scope": 2, "priority": 1}
    repeated = [
        f"Repeated {kind} policy in {', '.join(sorted(locations))}"
        for kind, locations in all_sites.items()
        if len(locations) > limits[kind]
    ]
    assert not repeated, "\n".join(repeated)
