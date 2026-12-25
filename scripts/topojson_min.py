"""Codificador TopoJSON mínimo para coberturas poligonais válidas.

Numa cobertura válida, vizinhos têm exatamente os mesmos vértices. Basta então quantizar,
achar os nós (onde muda o conjunto de anéis) e guardar cada arco uma única vez.
"""


def codificar(objetos, quant=1e5):
    """objetos: {nome: [(geometria shapely lon/lat, id, propriedades)]} -> dict TopoJSON"""
    todas = [g for fs in objetos.values() for g, *_ in fs]
    x0 = min(g.bounds[0] for g in todas); y0 = min(g.bounds[1] for g in todas)
    x1 = max(g.bounds[2] for g in todas); y1 = max(g.bounds[3] for g in todas)
    kx, ky = (x1 - x0) / (quant - 1), (y1 - y0) / (quant - 1)

    def anel(coords):
        out = []
        for x, y in coords:
            p = (round((x - x0) / kx), round((y - y0) / ky))
            if not out or p != out[-1]:
                out.append(p)
        if len(out) > 1 and out[0] == out[-1]:
            out.pop()
        return out

    est = {}
    viz = {}
    for nome, fs in objetos.items():
        est[nome] = []
        for g, i, pr in fs:
            pols = []
            for p in getattr(g, "geoms", [g]):
                aneis = [a for a in (anel(r.coords) for r in [p.exterior, *p.interiors]) if len(a) >= 3]
                if not aneis or len(anel(p.exterior.coords)) < 3:
                    continue
                pols.append(aneis)
                for a in aneis:
                    n = len(a)
                    for k in range(n):
                        viz.setdefault(a[k], set()).add(a[k - 1])
                        viz[a[k]].add(a[(k + 1) % n])
            est[nome].append((pols, i, pr))
    no = {p for p, v in viz.items() if len(v) != 2}
    arcos, pos = [], {}

    def arco(pts):
        t = tuple(pts)
        if t in pos:
            return pos[t]
        r = t[::-1]
        if r in pos:
            return ~pos[r]
        pos[t] = len(arcos)
        arcos.append(t)
        return pos[t]

    def fatia(a):
        n = len(a)
        cortes = [k for k in range(n) if a[k] in no]
        if not cortes:  # anel isolado: começa no menor ponto, para casar com o furo que o contém
            k = min(range(n), key=lambda j: a[j])
            b = a[k:] + a[:k]
            return [arco(b + b[:1])]
        out = []
        for c, k in enumerate(cortes):
            f = cortes[(c + 1) % len(cortes)]
            seg = a[k:f + 1] if f > k else a[k:] + a[:f + 1]
            out.append(arco(seg))
        return out

    objs = {}
    for nome, fs in est.items():
        gs = []
        for pols, i, pr in fs:
            ar = [[fatia(a) for a in p] for p in pols]
            o = {"type": "Polygon", "arcs": ar[0]} if len(ar) == 1 else {"type": "MultiPolygon", "arcs": ar}
            gs.append({**o, "id": i, "properties": pr})
        objs[nome] = {"type": "GeometryCollection", "geometries": gs}
    delta = []
    for t in arcos:
        d = [list(t[0])]
        d += [[b[0] - a[0], b[1] - a[1]] for a, b in zip(t, t[1:])]
        delta.append(d)
    return {"type": "Topology", "transform": {"scale": [kx, ky], "translate": [x0, y0]}, "objects": objs, "arcs": delta}


def decodificar(t, nome):
    """Volta para {id: MultiPolygon em lon/lat}. Usado nos testes."""
    from shapely.geometry import MultiPolygon, Polygon
    (kx, ky), (x0, y0) = t["transform"]["scale"], t["transform"]["translate"]
    ab = []
    for a in t["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in a:
            x += dx; y += dy
            pts.append((x * kx + x0, y * ky + y0))
        ab.append(pts)

    def anel(idx):
        out = []
        for i in idx:
            p = ab[i] if i >= 0 else ab[~i][::-1]
            out += p[1:] if out else p
        return out

    r = {}
    for g in t["objects"][nome]["geometries"]:
        ps = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        r[g["id"]] = MultiPolygon([Polygon(anel(p[0]), [anel(h) for h in p[1:]]) for p in ps])
    return r
