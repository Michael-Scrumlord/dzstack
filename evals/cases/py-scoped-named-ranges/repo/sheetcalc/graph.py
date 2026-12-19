"""Static dependencies. A forward edge points from a formula to an input."""

from collections import defaultdict


class Dependencies:
    def __init__(self):
        self.inputs = {}
        self.users = defaultdict(set)

    def replace(self, cell, inputs):
        previous = self.inputs.pop(cell, set())
        for old in previous - inputs:
            self.users[old].remove(cell)
            if not self.users[old]:
                del self.users[old]
        for new in inputs - previous:
            self.users[new].add(cell)
        if inputs:
            self.inputs[cell] = inputs

    def downstream(self, cells):
        seen = set(cells)
        pending = list(seen)
        while pending:
            cell = pending.pop()
            for user in self.users.get(cell, ()):
                if user not in seen:
                    seen.add(user)
                    pending.append(user)
        return seen

    def schedule(self, formulas):
        """Return postorder and the members of cycles in the supplied subgraph."""
        order = []
        active = {}
        path = []
        done = set()
        cyclic = set()

        def enter(cell):
            active[cell] = len(path)
            path.append(cell)
            return iter(sorted(self.inputs.get(cell, set()) & formulas))

        for root in sorted(formulas):
            if root in done:
                continue
            stack = [enter(root)]
            while stack:
                child = next(stack[-1], None)
                if child is None:
                    stack.pop()
                    cell = path.pop()
                    del active[cell]
                    done.add(cell)
                    order.append(cell)
                elif child in active:
                    cyclic.update(path[active[child]:])
                elif child not in done:
                    stack.append(enter(child))

        # A back edge identifies a cycle on the active path. A later path can
        # join an already visited part of the same cycle, so close over all
        # strongly connected components that contain those back edges.
        assigned = set()
        for root in reversed(order):
            if root in assigned:
                continue
            component = {root}
            assigned.add(root)
            pending = [root]
            while pending:
                for parent in self.users.get(pending.pop(), ()):
                    if parent in formulas and parent not in assigned:
                        assigned.add(parent)
                        component.add(parent)
                        pending.append(parent)
            if component & cyclic:
                cyclic.update(component)
        return order, cyclic
