import gzip
import http.server
import pathlib
import threading

import pytest

COMPRIME, CACHE = {".js", ".mjs", ".css", ".json", ".geojson", ".html", ".svg"}, {}
RAIZ = pathlib.Path(__file__).resolve().parents[2]
sync = pytest.importorskip("playwright.sync_api")
ARGS = ["--use-angle=swiftshader", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"]
TELAS = {"computador": dict(viewport={"width": 1440, "height": 900}), "celular": dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)}


class Servidor(http.server.SimpleHTTPRequestHandler):
    """Serve o repositório como o GitHub Pages: o site fica num subdiretório."""
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript", ".geojson": "application/json"}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(RAIZ), **k)

    def translate_path(self, p):
        return super().translate_path(p.replace("/bairros-sp/", "/docs/", 1))

    def do_GET(self):  # comprime texto, como o GitHub Pages
        p = pathlib.Path(self.translate_path(self.path.split("?")[0]))
        if p.is_dir():
            p = p / "index.html"
        if p.suffix in COMPRIME and p.is_file() and "gzip" in self.headers.get("Accept-Encoding", ""):
            if p not in CACHE:
                CACHE[p] = (p.stat().st_mtime, gzip.compress(p.read_bytes(), 6))
            corpo = CACHE[p][1]
            self.send_response(200)
            self.send_header("Content-Type", self.guess_type(str(p)))
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Content-Length", str(len(corpo)))
            self.end_headers()
            self.wfile.write(corpo)
        else:
            super().do_GET()

    def log_message(self, *a):
        pass


@pytest.fixture(scope="session")
def site():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Servidor)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{s.server_port}/bairros-sp/"
    s.shutdown()


@pytest.fixture(scope="session")
def navegador():
    with sync.sync_playwright() as p:
        b = p.chromium.launch(args=ARGS)
        yield b
        b.close()


class Pagina:
    def __init__(self, nav, site, tela="computador", **op):
        self.site, self.ctx = site, nav.new_context(**{**TELAS[tela], "locale": "pt-BR", "accept_downloads": True, **op})
        self.p = self.ctx.new_page()
        self.erros = []
        self.p.on("pageerror", lambda e: self.erros.append(str(e)))
        self.p.on("console", lambda m: self.erros.append(m.text) if m.type == "error" else None)

    def abrir(self, hash="", busca="", espera=True):
        self.p.goto(self.site + busca + hash)
        if espera:
            self.pronto()
        return self.p

    def pronto(self):
        self.p.wait_for_function("window.bairrosSP?.pronto", timeout=60000)
        self.p.wait_for_function("document.querySelectorAll('#abas button').length === 5")

    def buscar(self, t):
        self.p.fill("#q", t)
        self.p.wait_for_selector("#sugestoes li")
        self.p.wait_for_timeout(150)

    def escolher(self, t):
        self.buscar(t)
        self.p.keyboard.press("Enter")

    def titulo(self):
        return self.p.text_content("#conteudo h2")

    def tocar(self, lon, lat):
        """Clica no mapa na coordenada dada."""
        self.p.wait_for_function("!window.bairrosSP.mapa.map.isMoving()")
        x, y = self.p.evaluate("([a,b]) => { const p = window.bairrosSP.mapa.map.project([a,b]); return [p.x,p.y]; }", [lon, lat])
        self.p.mouse.click(x, y)


@pytest.fixture
def nova(navegador, site):
    abertas = []

    def f(tela="computador", **op):
        abertas.append(Pagina(navegador, site, tela, **op))
        return abertas[-1]

    yield f
    for a in abertas:
        a.ctx.close()
