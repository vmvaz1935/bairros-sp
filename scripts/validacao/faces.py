"""Carrega as faces de quadra e monta as dobras da validação cruzada."""
import pathlib

import numpy as np
import pandas as pd

CHAVE = ["COD_SETOR", "NUM_QUADRA", "NUM_FACE"]


def carregar(trab):
    """Faces com bairro do CEP (antes de qualquer suavização), rótulo V1 e CEP majoritário."""
    trab = pathlib.Path(trab)
    cache = trab / "faces_cep.pkl"
    if cache.exists():
        F = pd.read_pickle(cache)
    else:
        F = pd.read_pickle(trab / "faces.pkl")
        m = pd.read_pickle(trab / "cnefe_cep.pkl")
        m = m[m.BAIRRO.notna() & (m.NV_GEO_COORD.astype(int) <= 3)]
        c = m.groupby(CHAVE + ["CEP"]).size().rename("nc").reset_index()
        c = c.sort_values("nc", ascending=False).drop_duplicates(CHAVE)
        F = F.merge(c[CHAVE + ["CEP"]], on=CHAVE, how="left")
        F.to_pickle(cache)
    nomes = np.array(sorted(set(F.BAIRRO) | set(F.B)))
    idx = {b: i for i, b in enumerate(nomes)}
    return {
        "P": F[["x", "y"]].values, "n": F.n.values.astype(float), "nomes": nomes,
        "lab": F.BAIRRO.map(idx).values.astype(np.int64), "lab_v1": F.B.map(idx).values.astype(np.int64),
        "cep": F.CEP.values.astype(str),
        "quadra": (F.COD_SETOR.astype(str) + "/" + F.NUM_QUADRA.astype(str)).values,
    }


def dobras_grupo(grupo, k, semente=0):
    """Cada grupo (ex.: CEP) cai inteiro numa única dobra."""
    u, inv = np.unique(grupo, return_inverse=True)
    f = np.arange(len(u)) % k
    np.random.default_rng(semente).shuffle(f)
    return f[inv]


def dobras_bloco(P, lado, k, semente=0):
    """Blocos quadrados de `lado` metros; o bloco inteiro cai numa dobra."""
    c = np.floor(P / lado).astype(np.int64)
    return dobras_grupo(c[:, 0] * 10_000_000 + c[:, 1], k, semente)
