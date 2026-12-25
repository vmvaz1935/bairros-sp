"""Testa métodos e parâmetros por validação cruzada (CEP inteiro e blocos) e grava a tabela.

Uso: python scripts/experimental/comparar_metodos.py [dir de trabalho]
"""
import os
import pathlib
import sys
import time

import numpy as np

sys.path[:0] = [str(pathlib.Path(__file__).parent), str(pathlib.Path(__file__).parent.parent),
                str(pathlib.Path(__file__).parent.parent / "validacao")]
import metodos as M  # noqa: E402
from comum import DADOS, gravar  # noqa: E402
from faces import carregar, dobras_bloco, dobras_grupo  # noqa: E402

ident = lambda P, l, n, q: l  # noqa: E731
v1 = lambda P, l, n, q: M.suavizar_v1(P, l, n)  # noqa: E731
CAND = {
    "voronoi_cru": (ident, {"k": 1}),
    "v1": (v1, {"k": 1}),
    "v1_protegida5": (lambda P, l, n, q: M.suavizar_v1(P, l, n, protege=5), {"k": 1}),
    "v1_max5end": (lambda P, l, n, q: M.suavizar_v1(P, l, n, max_end=5), {"k": 1}),
    "v1_7de8": (lambda P, l, n, q: M.suavizar_v1(P, l, n, minimo=7), {"k": 1}),
    "v1_5de8": (lambda P, l, n, q: M.suavizar_v1(P, l, n, minimo=5), {"k": 1}),
    "quadra": (lambda P, l, n, q: M.por_quadra(l, n, q), {"k": 1}),
    **{f"knn{k}": (ident, {"k": k}) for k in (4, 6, 8, 12, 16)},
    "knn8_raio50": (ident, {"k": 8, "raio_min": 50, "adaptativo": False}),
    "knn8_n0.25": (ident, {"k": 8, "alfa": 0.25}),
    "knn8_n0.5": (ident, {"k": 8, "alfa": 0.5}),
    **{f"potts_b{b}": ((lambda b: lambda P, l, n, q: M.potts(P, l, n, beta=b))(b), {"k": 1}) for b in (0.5, 1.0, 2.0)},
    **{f"misto_{a}_r{h}_p{p}_k{k}": (g, {"misto": 1, "k": k, "raio": h, "perto": p})
       for a, g in (("cru", ident), ("7de8prot", lambda P, l, n, q: M.suavizar_v1(P, l, n, minimo=7, protege=5)))
       for h, p, k in ((30, 15, 8), (50, 0, 8), (50, 10, 8), (50, 15, 8), (50, 20, 8), (50, 15, 12), (80, 15, 8))},
}


def avaliar(F, dobra, nome):
    rel, kw = CAND[nome]
    P, lab, n, q = F["P"], F["lab"], F["n"], F["quadra"]
    pred = np.empty(len(P), int)
    for f in range(dobra.max() + 1):
        t, v = dobra != f, dobra == f
        l2 = rel(P[t], lab[t], n[t], q[t])
        k2 = {k: x for k, x in kw.items() if k != "misto"}
        pred[v] = (M.classificar_misto if "misto" in kw else M.classificar)(P[t], l2, n[t], P[v], **k2)
    return pred


def principal(trab):
    F = carregar(trab)
    dob = {"cep": dobras_grupo(F["cep"], 5), "bloco500": dobras_bloco(F["P"], 500, 5), "bloco200": dobras_bloco(F["P"], 200, 5)}
    print({k: np.bincount(v).tolist() for k, v in dob.items()})
    tam = np.bincount(F["lab"])[F["lab"]]
    out = []
    for nome in CAND:
        t0 = time.time()
        r = {"metodo": nome}
        for d, v in dob.items():
            ok = avaliar(F, v, nome) == F["lab"]
            r[f"{d}_faces_pct"] = round(100 * float(ok.mean()), 2)
            r[f"{d}_enderecos_pct"] = round(100 * float((ok * F["n"]).sum() / F["n"].sum()), 2)
            r[f"{d}_bairros_pequenos_pct"] = round(100 * float(ok[tam <= 30].mean()), 2)
        l2 = CAND[nome][0](F["P"], F["lab"], F["n"], F["quadra"])
        r["faces_mudadas"] = int((l2 != F["lab"]).sum())
        r["bairros_que_somem"] = int(len(np.unique(F["lab"])) - len(np.unique(l2)))
        r["segundos"] = round(time.time() - t0, 1)
        out.append(r)
        print(*r.values(), flush=True)
    gravar(DADOS / "experimental" / "parametros_testados.json", {"faces": len(F["P"]), "resultados": out}, indent=1)


if __name__ == "__main__":
    principal(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("TRABALHO", "."))
