"""Confronta pontos nomeados com polígonos de bairro, tratando nomes repetidos e fronteiras."""
import numpy as np
import shapely

from comum import norm

FRONTEIRA_M = 10.0  # ordem de grandeza da simplificação do traçado (4 a 8 m)
LIMIARES = (50, 100, 250, 500, 1000)


def indice_nomes(nomes):
    """nome normalizado (sem parênteses) -> todos os índices com esse nome."""
    d = {}
    for i, n in enumerate(nomes):
        d.setdefault(norm(n), []).append(i)
    return d


def confrontar(nome, ponto, nomes, G, arvore, idx, distritos=frozenset()):
    """Classifica um ponto (UTM). Distância é ao MAIS PRÓXIMO entre os bairros de mesmo nome.

    classe: dentro | fronteira | perto (até 250 m) | fora | sem_nome_postal
    """
    k = norm(nome)
    cand = idx.get(k, [])
    ach = arvore.query(ponto, predicate="intersects")
    r = {"nome": nome, "esperado": [str(nomes[i]) for i in cand],
         "encontrado": str(nomes[ach[0]]) if len(ach) else None,
         "homonimo_distrito": k in distritos, "dist_m": None}
    if not cand:
        r["classe"] = "sem_nome_postal"
        return r
    d = shapely.distance(ponto, G[cand])
    j = int(np.argmin(d))
    r["dist_m"] = round(float(d[j]), 1)
    b = float(shapely.distance(ponto, shapely.boundary(G[cand[j]])))
    r["classe"] = ("fronteira" if b <= FRONTEIRA_M else "dentro" if d[j] == 0 else "perto" if d[j] <= 250 else "fora")
    return r


def resumo(rs):
    """Métricas sobre os pontos com correspondência; sempre com denominador."""
    v = [r for r in rs if r["dist_m"] is not None]
    if not v:
        return {"n": 0}
    d = np.array([r["dist_m"] for r in v])
    s = {"n": len(v), "sem_correspondencia": len(rs) - len(v)}
    s["dentro_pct"] = round(100 * float((d == 0).mean()), 1)
    s["na_fronteira"] = sum(r["classe"] == "fronteira" for r in v)
    s.update({f"p{p}_m": round(float(np.percentile(d, p)), 1) for p in (50, 75, 90, 95)})
    fora = d[d > 0]
    s["mediana_dos_que_caem_fora_m"] = round(float(np.median(fora)), 1) if len(fora) else 0.0
    s.update({f"ate_{t}m_pct": round(100 * float((d <= t).mean()), 1) for t in LIMIARES})
    return s
