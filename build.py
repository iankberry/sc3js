"""Bundle the browser prototype's pages, each into one self-contained file.

usage: python3 build.py                    every page, into dist/
       python3 build.py out.html           the viewer alone, to another place
       python3 build.py <page> [out.html]  one page by name: viewer, game

  viewer   dist/SC3JS-Viewer.html   the test bed: the city with a bar of tools and panels (src/ui/)
  game     dist/SC3JS.html          the game's own interface (src/game/, drawn with src/gameui/)

A page holds only this repository's code; the game data is read from the folder you pick when you open it.

How a bundle is made.  A page's script starts at one module (src/ui/main.js for the viewer).  This follows its
imports, puts every module it reaches in an order where each comes after the modules it imports, takes the import
statements and the word "export" out, and joins the lot into one plain script inside the page's template (with its
style sheet as its styles).  No bundler, nothing to install.

That is simple, and it puts three rules on the modules.  This script checks them and stops with a message if one is
broken:

  1. A name declared at the top of a module must not be declared at the top of any other module of the same page,
     because in the page they all share one scope.  (Two pages may each have a module that declares the same name.)
  2. Imports and exports are the plain kind only: import { a, b } from './x.js' and export in front of a declaration.
     No default exports, no "import * as", no renaming with "as".
  3. Modules outside a page's own folder (src/ui/, src/game/) must not import each other in a circle.  (A page's own
     modules may: they only call each other from inside functions.)

A template may hold the marker /*BUILD*/ once, inside a script: it becomes { commit, date, built }, the commit the
page was built from (with "+" when files were changed since), that commit's date and the time of the build.
"""

import datetime
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src")
DIST = os.path.join(HERE, "dist")

# The pages: the module each starts at, its template and style sheet (all under src/), and the file it makes in dist/.
PAGES = {
    "viewer": ("ui/main.js", "ui/viewer.html", "ui/viewer.css", "SC3JS-Viewer.html"),
    "game": ("game/main.js", "game/game.html", "game/game.css", "SC3JS.html"),
}

# The folders whose modules are a page's own and may import each other in a circle.
OWN = ("src/ui/", "src/game/")

# An import statement, which may run over several lines.
IMPORT = re.compile(r"^import\b[^;]*;[ \t]*$", re.M)
# The one form of import this build understands.
PLAIN_IMPORT = re.compile(r"^import\s*\{([^}]*)\}\s*from\s*'(\.[^']*)';$", re.S)
# "export" in front of a declaration.
EXPORT = re.compile(r"^export (?=(const|function|class|async|let)\b)", re.M)
# A name declared at the top of a module (Prettier keeps these at the start of a line).
DECLARATION = re.compile(
    r"^(?:export )?(?:async )?(?:function\*?|class|const|let)\s+([A-Za-z_$][\w$]*)", re.M
)


def name_of(path):
    """A module's path as the messages and the bundle's markers show it."""
    return os.path.relpath(path, HERE).replace(os.sep, "/")


def stop(message):
    sys.exit("build.py: " + message)


def read_module(path):
    """Returns a module's source and the paths of the modules it imports, in the order it imports them."""
    with open(path) as file:
        source = file.read()
    imports = []
    for statement in IMPORT.findall(source):
        plain = PLAIN_IMPORT.match(statement.strip())
        if not plain:
            stop(name_of(path) + ": only \"import { a, b } from './x.js';\" is understood, not\n  " + statement)
        if re.search(r"\bas\b", plain.group(1)):
            stop(name_of(path) + ": an import must not rename with 'as':\n  " + statement)
        imports.append(os.path.normpath(os.path.join(os.path.dirname(path), plain.group(2))))
    if re.search(r"^export\s+(default\b|\{|\*)", source, re.M):
        stop(name_of(path) + ": only 'export' in front of a declaration is understood")
    return source, imports


def modules_in_order(entry):
    """Every module the entry reaches, each after the modules it imports."""
    sources = {}
    imports = {}
    order = []
    state = {}  # path -> 'open' while its imports are being followed, 'done' afterwards
    trail = []

    def visit(path):
        if not os.path.isfile(path):
            stop(name_of(trail[-1]) + " imports " + name_of(path) + ", which does not exist")
        sources[path], imports[path] = read_module(path)
        state[path] = "open"
        trail.append(path)
        for dependency in imports[path]:
            if state.get(dependency) == "open":
                circle = trail[trail.index(dependency) :] + [dependency]
                if any(not name_of(module).startswith(OWN) for module in circle):
                    stop("modules import each other in a circle:\n  " + " -> ".join(map(name_of, circle)))
            elif dependency not in state:
                visit(dependency)
        trail.pop()
        state[path] = "done"
        order.append(path)

    visit(entry)
    return [(path, sources[path]) for path in order]


def check_names(modules):
    """Stops if two modules declare the same name at their top level."""
    declared_in = {}
    for path, source in modules:
        for name in DECLARATION.findall(source):
            if name in declared_in and declared_in[name] != path:
                stop(
                    "'%s' is declared at the top of both %s and %s; in the page they share one scope, so one "
                    "of them needs another name" % (name, name_of(declared_in[name]), name_of(path))
                )
            declared_in[name] = path


def bundle(modules):
    """The modules as one script: imports and the word 'export' taken out, a line before each to say which it is."""
    parts = []
    for path, source in modules:
        source = EXPORT.sub("", IMPORT.sub("", source)).strip("\n")
        parts.append("// ===== " + name_of(path) + " =====\n" + source)
    return "\n\n".join(parts)


def stamp():
    """Where and when a page was built: the commit, its date and the time now, as the text of a JavaScript object."""

    def git(*words):
        try:
            return subprocess.run(
                ("git",) + words, cwd=HERE, capture_output=True, text=True, check=True
            ).stdout.strip()
        except (OSError, subprocess.CalledProcessError):
            return ""

    commit = git("rev-parse", "--short", "HEAD")
    if commit and git("status", "--porcelain", "--untracked-files=no"):
        commit += "+"
    return json.dumps(
        {
            "commit": commit or "unknown",
            "date": git("log", "-1", "--format=%cI"),
            "built": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
    )


def build(page, out):
    """Makes one page and writes it to `out`."""
    entry, template, styles_file, _ = (os.path.join(SRC, *part.split("/")) for part in PAGES[page])
    modules = modules_in_order(entry)
    check_names(modules)
    script = bundle(modules)
    if "</script" in script:
        stop("the script must not contain '</script', which would end it early in the page")
    with open(template) as file:
        text = file.read()
    with open(styles_file) as file:
        styles = file.read()
    for marker in ("/*STYLES*/", "/*BUNDLE*/"):
        if text.count(marker) != 1:
            stop(name_of(template) + " must contain " + marker + " exactly once")
    if text.count("/*BUILD*/") > 1:
        stop(name_of(template) + " must not contain /*BUILD*/ more than once")
    text = text.replace("/*BUILD*/", stamp())
    text = text.replace("/*STYLES*/", styles.strip("\n")).replace("/*BUNDLE*/", script)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    with open(out, "w") as file:
        file.write(text)
    print(out, len(text), "bytes,", len(modules), "modules")


def main():
    words = sys.argv[1:]
    if words and words[0] in PAGES:
        page = words.pop(0)
        build(page, words[0] if words else os.path.join(DIST, PAGES[page][3]))
    elif words:
        build("viewer", words[0])
    else:
        for page, parts in PAGES.items():
            build(page, os.path.join(DIST, parts[3]))


if __name__ == "__main__":
    main()
