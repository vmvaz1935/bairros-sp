"""Mede o mapa original e o atual no mesmo navegador, e tira as capturas.

Uso: python scripts/benchmarks/medir_mapa.py [--capturas]
Chromium sem GPU (SwiftShader): os tempos de WebGL são piores que num aparelho real.
"""
import json
import pathlib
import statistics as st
import sys
import threading
import http.server

R = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(R / "tests" / "e2e"))
from conftest import ARGS, Servidor  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

SAIDA = R / "docs-tecnicos" / "relatorios" / "desempenho.json"
CAP = R / "docs-tecnicos" / "sprint" / "capturas" / "depois"
PRONTO = {"original": "document.querySelectorAll('#stats div').length === 3", "atual": "window.bairrosSP"}
TELAS = {"computador": (1440, 900, False), "celular": (390, 844, True)}
BUSCA = {"original": """() => { const q = document.querySelector('#q'), t = performance.now(); q.value = 'jardim'; q.dispatchEvent(new Event('input')); return performance.now() - t; }""",
         "atual": """async () => { const { Busca } = await import('./js/busca.js'), D = await import('./js/dados.js'); const b = new Busca(); const t = await D.buscarJson('bairros.json');
           t.linhas.forEach(l => b.adicionar('bairro', l[1], l)); const r = await D.buscarJson('ruas.json'); b.comRuas(r); b.procurar('aquecer'); const t0 = performance.now(); for (let i = 0; i < 10; i++) b.procurar('jardim'); return (performance.now() - t0) / 10; }"""}


def medir(b, base, qual, tela, rede=None, n=5):
    w, h, m = TELAS[tela]
    r = {"interativo_ms": [], "heap_mb": [], "transferido_kb": [], "requisicoes": [], "busca_ms": []}
    for _ in range(n):
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=m, has_touch=m)
        p = c.new_page()
        cdp = c.new_cdp_session(p)
        cdp.send("Network.enable")
        if rede:
            cdp.send("Network.emulateNetworkConditions", rede)
        tot = [0, 0]
        cdp.on("Network.loadingFinished", lambda e: (tot.__setitem__(0, tot[0] + e["encodedDataLength"]), tot.__setitem__(1, tot[1] + 1)))
        p.goto(base + ("docs-tecnicos/arquivo/index-original.html" if qual == "original" else "bairros-sp/"), wait_until="commit")
        p.wait_for_function(PRONTO[qual], timeout=120000)
        r["interativo_ms"].append(p.evaluate("performance.now()"))
        p.wait_for_timeout(2500)
        r["transferido_kb"].append(tot[0] / 1024)
        r["requisicoes"].append(tot[1])
        cdp.send("HeapProfiler.collectGarbage")
        r["heap_mb"].append(p.evaluate("performance.memory.usedJSHeapSize / 1e6"))
        if not rede:
            r["busca_ms"].append(p.evaluate(BUSCA[qual]))
        c.close()
    return {k: round(st.median(v), 1) for k, v in r.items() if v}


CENAS = [("inicio", ""), ("bairro", "#bairro=b0780"), ("escuro", "#tema=escuro&mapa=-23.56,-46.66,12.6"), ("evidencia", "#camadas=distritos,incerteza"), ("comparar", "#comparar=b0780,b0060,b1095&tema=claro"),
         ("3d", "#bairro=b0780&v=3d"), ("foto-aerea", "#bairro=b0780&base=foto"), ("densidade", "#cor=densidade"), ("conferencia", "#camadas=distritos,validacao&mapa=-23.56,-46.65,12")]


def capturas(b, base):
    CAP.mkdir(parents=True, exist_ok=True)
    for tela, (w, h, m) in TELAS.items():
        for nome, hs in CENAS:
            c = b.new_context(viewport={"width": w, "height": h}, is_mobile=m, has_touch=m, locale="pt-BR", color_scheme="light")
            p = c.new_page()
            p.goto(base + "bairros-sp/" + hs)
            p.wait_for_function("window.bairrosSP?.pronto", timeout=60000)
            p.wait_for_timeout(9000 if nome in ("3d", "foto-aerea") else 4500)
            p.screenshot(path=str(CAP / f"{tela}-{nome}.jpg"), type="jpeg", quality=78)
            c.close()


def principal():
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Servidor)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{s.server_port}/"
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=ARGS)
        if "--capturas" in sys.argv:
            return capturas(b, base)
        lenta = {"offline": False, "latency": 150, "downloadThroughput": 1.6e6 / 8, "uploadThroughput": 750e3 / 8}
        r = {"ambiente": "Chromium sem GPU, 2 núcleos; mediana de 5 execuções (3 na rede lenta). Servidor local com gzip, como o GitHub Pages. O mapa original busca os dados no raw.githubusercontent.com.",
             "local": {q: {t: medir(b, base, q, t) for t in TELAS} for q in PRONTO},
             "rede_lenta_1_6_mbps": {q: medir(b, base, q, "celular", lenta, 3) for q in PRONTO}}
        SAIDA.write_text(json.dumps(r, indent=1, ensure_ascii=False))
        print(json.dumps(r, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    principal()
