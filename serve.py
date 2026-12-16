"""Serve the built pages next to the game data, for the browser tests and for trying a page without picking a folder.

usage: python3 serve.py [port]      (default 8765, this computer only)

  /                       dist/SC3JS-Viewer.html             (build them first: python3 build.py)
  /SC3JS.html             dist/SC3JS.html                    (the game's own interface; so is any page in dist/
                          by its name; the pages' older names, SimCity3000.html and
                          SimCity3000-Viewer.html, still answer with these two)
  /game-files.json        game-files.json                    (the list of game files the page loads over http)
  /sound-files.json       the files under game/Apps/Res/Sound, listed as they are found (read one at a time, when
                          a sound is first wanted)
  /building-files.json    the building files (.bld) of game/Buildings, listed as they are found (the Building List
                          Editor lists them and reads one when it is chosen)
  /ui-files.json          the files of the game's interface, listed as they are found: the pictures and pointers
                          under game/Apps/Res/UI/Shared, the fonts and texts of game/Apps/Res/Text in every language,
                          the keys of game/Apps/Res/Hotkeys and the lanes of each language under game/Apps/Res/SSimData
                          (the page reads those of the language chosen and English: src/app/language.js)
  /game/...               game/                              (your unpacked copy; not in the repository)
"""

import http.server
import json
import os
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(ROOT, "game")
DIST = os.path.join(ROOT, "dist")
PAGE = os.path.join(DIST, "SC3JS-Viewer.html")
NOT_FOUND = os.path.join(DIST, "__not_found__")


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        """The file a request is answered with: the page, the list of game files, or a file under game/."""
        path = urllib.parse.unquote(path.split("?", 1)[0].split("#", 1)[0])
        if path in ("/", "/index.html", "/SC3JS-Viewer.html", "/SimCity3000-Viewer.html"):
            return PAGE
        # the game page's old name, for tests and links written before the rename
        if path == "/SimCity3000.html":
            return os.path.join(DIST, "SC3JS.html")
        # any other built page, by its name: /SC3JS.html
        if path.endswith(".html") and "/" not in path[1:] and os.path.isfile(os.path.join(DIST, path[1:])):
            return os.path.join(DIST, path[1:])
        if path == "/game-files.json":
            return os.path.join(ROOT, "game-files.json")
        if path.startswith("/game/"):
            full = os.path.normpath(os.path.join(GAME, path[len("/game/") :]))
            # nothing outside game/, whatever the path says
            if full.startswith(GAME + os.sep):
                return full
        return NOT_FOUND

    def do_GET(self):
        """Answers the lists made from the folder as it is; everything else is a file."""
        lists = {
            "/sound-files.json": sound_files,
            "/building-files.json": building_files,
            "/ui-files.json": ui_files,
        }
        make = lists.get(self.path.split("?", 1)[0])
        if not make:
            return super().do_GET()
        body = json.dumps(make()).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


def files_under(*parts):
    """The files under a folder of the game as paths from the repository's top, spelled as the disk spells them."""
    found = []
    for folder, _, names in os.walk(os.path.join(GAME, *parts), followlinks=True):
        for name in names:
            found.append(os.path.relpath(os.path.join(folder, name), GAME).replace(os.sep, "/"))
    return ["game/" + path for path in sorted(found)]


def sound_files():
    """The game's sound files."""
    return files_under("Apps", "Res", "Sound")


def building_files():
    """The game's building files (.bld) in its Buildings folder."""
    return [path for path in files_under("Buildings") if path.lower().endswith(".bld")]


def ui_files():
    """What the game's interface is drawn from, in every language, and each language's lanes; the page takes the
    files it wants (gameui/art.js, assets/assets.js) in the language chosen."""
    keep = (".ixf", ".fbf", ".cur", ".bmp")
    with open(os.path.join(ROOT, "game-files.json")) as listed:
        served = {path.lower() for path in json.load(listed)}
    # the lanes of each language that game-files.json does not list already
    lanes = [
        path for path in files_under("Apps", "Res", "SSimData") if path.count("/") > 4 and path.lower() not in served
    ]
    found = (
        files_under("Apps", "Res", "UI", "Shared")
        + files_under("Apps", "Res", "Text")
        + files_under("Apps", "Res", "Hotkeys")
        + lanes
    )
    return [path for path in found if path.lower().endswith(keep)]


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print("http://127.0.0.1:%d/" % port)
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()


if __name__ == "__main__":
    main()
