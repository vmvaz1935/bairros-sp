"""Índice de ruas e CEPs para a busca do mapa.

Uso: TRABALHO=<pasta com cnefe_cep.pkl> python scripts/11_indice_ruas_ceps.py

A posição é a mediana dos endereços do CEP no CNEFE. CEPs com menos de 10 endereços
não recebem posição, para não expor um endereço individual.
"""
import csv
import os
import re

import pandas as pd

from comum import DADOS, RAIZ, WEB, gravar

MIN_ENDERECOS = 10


def limpa(rua):
    """'Praça da Sé - lado ímpar' -> 'Praça da Sé'"""
    return re.sub(r"\s+-\s+(lado|de |até|ao fim|do |a partir|n[ºo°]).*$", "", str(rua), flags=re.I).strip()


def principal():
    with open(DADOS / "identificadores.csv", encoding="utf-8") as f:
        ids = {r["bairro"]: int(r["id"][1:]) for r in csv.DictReader(f)}
    c = pd.read_csv(RAIZ / "dados_brutos" / "cep_sp.csv", sep=";", header=None, dtype=str, on_bad_lines="skip",
                    names=["CEP", "UF", "CIDADE", "BAIRRO", "RUA", "COMP"], usecols=range(6))
    c = c[(c.CIDADE == "São Paulo") & c.BAIRRO.isin(ids)].drop_duplicates("CEP")
    c["RUA"] = c.RUA.map(limpa)
    m = pd.read_pickle(os.path.join(os.environ["TRABALHO"], "cnefe_cep.pkl"))
    m = m[m.BAIRRO.notna() & (m.NV_GEO_COORD.astype(int) <= 3)]
    p = m.groupby("CEP").agg(lon=("LONGITUDE", "median"), lat=("LATITUDE", "median"), n=("LATITUDE", "size"))
    p.loc[p.n < MIN_ENDERECOS, ["lon", "lat"]] = None
    c = c.merge(p, left_on="CEP", right_index=True, how="left")

    def pos(r):
        return [round(r.lon, 4), round(r.lat, 4)] if r.lon == r.lon else []

    pasta = WEB / "cep"
    for pre, g in c.groupby(c.CEP.str[:3]):
        gravar(pasta / f"{pre}.json", {r.CEP[3:]: [ids[r.BAIRRO], r.RUA, *pos(r)] for r in g.itertuples()}, separators=(",", ":"))
    ruas = c.groupby(["RUA", "BAIRRO"]).agg(lon=("lon", "median"), lat=("lat", "median"), cep=("CEP", "first"), q=("CEP", "size")).reset_index()
    ruas = ruas[ruas.RUA.str.len() > 2].sort_values("RUA")
    gravar(WEB / "ruas.json", [[r.RUA, ids[r.BAIRRO], *(pos(r) or [None, None]), r.cep if r.q == 1 else ""] for r in ruas.itertuples()], separators=(",", ":"))
    print("CEPs", len(c), "com posição", int(c.lon.notna().sum()), "| ruas", len(ruas), "| arquivos", c.CEP.str[:3].nunique())


if __name__ == "__main__":
    principal()
