"""Jornadas completas no navegador, em computador e celular."""
import json
import re

import pytest

pytestmark = pytest.mark.e2e
JP, CC = [-46.6579, -23.5692], [-46.6690, -23.5600]


@pytest.mark.parametrize("tela", ["computador", "celular"])
def test_jornada_completa(nova, tela):
    n = nova(tela, permissions=["clipboard-read", "clipboard-write"])
    p = n.abrir()
    p.evaluate("delete Navigator.prototype.share")
    n.escolher("jardim paulista")
    p.wait_for_selector("h2:text-is('Jardim Paulista')")
    assert "Distrito Jardim Paulista" in p.text_content("#conteudo .sub")
    assert p.locator("#conteudo .chips button", has_text="Cerqueira César").count() == 1
    p.click("[data-acao=comparar]")
    n.escolher("cerqueira cesar")
    p.wait_for_selector("h2:text-is('Cerqueira César')")
    p.click("[data-acao=comparar]")
    n.escolher("paraiso")
    p.wait_for_selector("h2:text-is('Paraíso')")
    p.click("[data-acao=comparar]")
    p.click("#abas [data-id=comparar]")
    assert p.locator("thead th").count() == 4
    p.click("#abas [data-id=camadas]")
    p.locator("label:has([data-id=estacoes])").click()
    p.wait_for_function("window.bairrosSP.mapa.map.getSource('op-estacoes')")
    # raio
    p.click("#abas [data-id=morar]")
    p.click("[data-acao=marcar-raio]")
    p.wait_for_timeout(500)
    c = p.evaluate("window.bairrosSP.mapa.map.getCenter().toArray()")
    n.tocar(*c)
    p.wait_for_selector("text=/bairros? tocados?/")
    # medir
    p.click("#abas [data-id=medir]")
    p.click("[data-acao=medir-distancia]")
    p.wait_for_timeout(1400)
    c = p.evaluate("window.bairrosSP.mapa.map.getCenter().toArray()")
    n.tocar(*c)
    n.tocar(c[0] + .002, c[1] + .001)
    p.click("[data-acao=concluir]")
    assert re.search(r"Distância: \d+ m", p.text_content("#conteudo"))
    # compartilhar e reabrir
    p.click("#abas [data-id=comparar]")
    p.locator("#conteudo [data-acao=compartilhar]").click()
    p.wait_for_selector("text=Link copiado")
    link = p.evaluate("navigator.clipboard.readText()")
    assert "comparar=" in link and "estacoes" in link
    m = nova(tela)
    m.p.goto(link)
    m.pronto()
    assert m.p.evaluate("window.bairrosSP.E.comparar.length") == 3
    assert m.p.evaluate("window.bairrosSP.E.camadas.has('estacoes')")
    with m.p.expect_download() as d:
        m.p.click("#abas [data-id=comparar]") if m.p.locator("[data-acao=exportar-comparar]").count() == 0 else None
        m.p.click("[data-acao=exportar-comparar]")
    assert d.value.suggested_filename == "comparacao-bairros.csv"
    m.p.click("[data-acao=inicio]")
    assert m.titulo() == "São Paulo, bairro a bairro"
    assert n.erros == [] and m.erros == []


@pytest.mark.parametrize("texto,primeiro", [
    ("jd paulista", "Jardim Paulista"), ("PINHEIROS", "Pinheiros"), ("pinhieros", "Pinheiros"), ("vl madalena", "Vila Madalena"), ("higienopolis", "Higienópolis"),
    ("tatuape", "Tatuapé"), ("vila nova conceicao", "Vila Nova Conceição"), ("jardins", "Jardins"), ("pompeia", "Pompeia"), ("chacara klabin", "Chácara Klabin"), ("panamby", "Panamby"),
    ("vila olimpia", "Vila Olímpia"), ("cerqueira", "Cerqueira César"), ("brooklin", "Brooklin"), ("01310-100", "01310-100"), ("-23.5614, -46.6559", "-23.56140, -46.65590")])
def test_busca(nova_unica, texto, primeiro):
    n = nova_unica
    n.p.fill("#q", "")
    n.buscar(texto)
    n.p.wait_for_function("t => document.querySelector('#sugestoes b')?.textContent === t", arg=primeiro, timeout=8000)


@pytest.fixture(scope="module")
def nova_unica(navegador, site):
    from conftest import Pagina
    n = Pagina(navegador, site)
    n.abrir()
    yield n
    n.ctx.close()


def test_busca_de_rua_e_vazia(nova):
    n = nova()
    p = n.abrir()
    n.buscar("haddock lobo")
    p.wait_for_selector("#sugestoes b:has-text('Rua Haddock Lobo')", timeout=15000)
    p.fill("#q", "xqzwv kkk")
    p.wait_for_selector("#sugestoes .vazio")


def test_que_bairro_e_este_e_divisa(nova):
    n = nova()
    p = n.abrir("#mapa=-23.5692,-46.6579,15.5")
    n.tocar(*JP)
    p.wait_for_selector("h2:text-is('Jardim Paulista')")
    assert "da divisa" in p.text_content(".aviso")
    p.keyboard.press("Escape")
    p.wait_for_selector("h2:text-is('São Paulo, bairro a bairro')")
    assert n.erros == []


def test_ponto_na_divisa_mostra_alternativas(nova):
    n = nova()
    p = n.abrir("#bairro=b0780")
    # pega um vértice do contorno pelos próprios dados do site
    v = p.evaluate("""async () => { const G = await import('./js/geo.js'), D = await import('./js/dados.js'); const t = await D.buscarJson('bairros.topo.json'); const g = G.lerTopo(t,'bairros').get(780).geometry; return g.coordinates[0][0][20]; }""")
    p.goto(n.site + f"?r#ponto={v[1]:.6f},{v[0]:.6f}")
    n.pronto()
    assert "Este ponto está na divisa" in p.text_content("#conteudo")
    assert " ou " in p.text_content(".aviso")


def test_fora_da_capital(nova):
    p = nova().abrir("#ponto=-23.4500,-46.5300")
    assert "Fora da capital" in p.text_content("#conteudo")


def test_voltar_e_avancar(nova):
    n = nova()
    p = n.abrir()
    n.escolher("moema")
    p.wait_for_selector("h2:text-is('Moema')")
    n.escolher("santana")
    p.wait_for_selector("h2:text-is('Santana')")
    p.go_back()
    p.wait_for_selector("h2:text-is('Moema')")
    p.go_forward()
    p.wait_for_selector("h2:text-is('Santana')")
    p.reload()
    n.pronto()
    assert n.titulo() == "Santana"


def test_link_de_distrito_tema_e_3d(nova):
    n = nova()
    p = n.abrir("#distrito=62-pinheiros&tema=escuro&v=3d&mapa=-23.566,-46.69,14.5,30,50")
    assert p.evaluate("document.documentElement.dataset.tema") == "escuro"
    p.wait_for_selector("text=Distrito oficial")
    assert round(p.evaluate("window.bairrosSP.mapa.map.getPitch()")) == 50
    p.click("[data-acao=tres]")
    p.wait_for_function("window.bairrosSP.mapa.map.getPitch() < 1")


def test_link_invalido_nao_quebra(nova):
    n = nova()
    p = n.abrir("#bairro=b9999&mapa=a,b,c&camadas=nada,<x>&cor=foo&comparar=b0001,zz")
    assert n.erros == [] and p.evaluate("window.bairrosSP.E.comparar") == [1]


@pytest.mark.parametrize("alvo", ["osm", "incerteza", "limites", "manifesto", "nomes", "estacoes"])
def test_camada_opcional_fora_do_ar(nova, alvo):
    n = nova()
    n.p.route(re.compile(rf"/data/(camadas/)?{alvo}\."), lambda r: r.fulfill(status=503, body="fora"))
    p = n.abrir(espera=False)
    p.wait_for_function("window.bairrosSP")
    n.escolher("moema")
    p.wait_for_selector("h2:text-is('Moema')")
    if alvo in ("osm", "incerteza"):
        p.click("#abas [data-id=camadas]")
        p.locator(f"label:has([data-id={alvo}])").click()
        p.wait_for_selector("#avisos >> text=não carregou", timeout=15000)
        assert not p.is_checked(f"input[data-id={alvo}]")
    assert not [e for e in n.erros if "503" not in e]


def test_bairros_indisponiveis_mostra_saida(nova):
    n = nova()
    n.p.route("**/bairros.topo.json", lambda r: r.abort())
    n.abrir(espera=False)
    n.p.wait_for_selector("text=Não deu para abrir os bairros", timeout=20000)
    assert n.p.is_visible("#tentar")


def test_recupera_de_falha_passageira(nova):
    n = nova()
    vezes = []
    n.p.route("**/data/bairros.json", lambda r: (vezes.append(1), r.fulfill(status=502) if len(vezes) < 3 else r.continue_()))
    n.abrir()
    assert len(vezes) == 3


def test_mapa_base_fora_do_ar(nova):
    n = nova()
    n.p.route("**/tiles.openfreemap.org/**", lambda r: r.abort())
    n.abrir()
    n.escolher("moema")
    n.p.wait_for_selector("h2:text-is('Moema')")
    n.p.wait_for_function("window.bairrosSP.mapa.map.queryRenderedFeatures({layers:['bairros-fundo']}).length > 0")
    n.p.wait_for_selector("text=ruas do mapa-base não carregaram")


@pytest.mark.parametrize("tela", ["computador", "celular"])
def test_sem_webgl(nova, tela):
    n = nova(tela)
    p = n.abrir(busca="?simples")
    assert p.evaluate("window.bairrosSP.mapa.tipo") == "simples"
    n.escolher("pinheiros")
    p.wait_for_selector("h2:text-is('Pinheiros')")
    p.click("#abas [data-id=camadas]")
    assert "não tem WebGL" in p.text_content("#conteudo")
    assert n.erros == []


def test_localizacao_simulada_nao_vai_para_a_url(nova):
    n = nova("celular", geolocation={"longitude": JP[0], "latitude": JP[1]}, permissions=["geolocation"])
    p = n.abrir()
    p.click("[data-acao=localizar]")
    p.wait_for_selector("text=Você está em Jardim Paulista")
    p.click("[data-acao=localizar]")
    p.wait_for_timeout(1500)
    assert p.locator(".aqui").count() == 1
    assert "ponto=" not in p.url


def test_localizacao_negada(nova):
    n = nova()
    p = n.abrir()
    p.evaluate("() => { navigator.geolocation.getCurrentPosition = (a, b) => b({code: 1}); }")
    p.click("[data-acao=localizar]")
    p.wait_for_selector("text=localização está bloqueada")


def test_imoveis_custo_desconhecido_e_csv(nova, tmp_path):
    n = nova()
    p = n.abrir()
    p.click("#abas [data-id=morar]")
    p.click("[data-acao=novo-imovel]")
    p.fill("[name=nome]", "=Apê <b>teste</b>")
    p.fill("[name=aluguel]", "3000")
    p.fill("[name=condominio]", "800")
    p.fill("[name=area]", "50")
    p.click("button[type=submit]")
    t = p.text_content("#conteudo .item")
    assert "3.800" in t and "76" in t and "Falta informar IPTU, seguro e outras taxas" in t
    assert p.locator("#conteudo .item b b").count() == 0
    with p.expect_download() as d:
        p.click("[data-acao=exportar-imoveis]")
    csv = open(d.value.path(), encoding="utf-8-sig").read()
    assert "'=Apê" in csv and ";3000;800;;;;3800;" in csv
    f = tmp_path / "i.csv"
    f.write_text(csv, encoding="utf-8")
    p.evaluate("() => { window.confirm = () => true; }")
    p.click("[data-acao=apagar-tudo]")
    with p.expect_file_chooser() as c:
        p.click("[data-acao=importar-imoveis]")
    c.value.set_files(str(f))
    p.wait_for_selector("text=1 imóvel importado")
    i = json.loads(p.evaluate("localStorage.getItem('bairros-sp:imoveis')"))[0]
    assert i["nome"].startswith("=Apê") and i["iptu"] == "" and i["aluguel"] == "3000"
    assert "imove" not in p.url and "3000" not in p.url


@pytest.mark.parametrize("tipo", ["geojson", "kml", "csv"])
def test_exportacao_do_bairro(nova, tipo):
    n = nova()
    p = n.abrir("#bairro=b0780")
    p.click("[data-acao=acoes-bairro]")
    with p.expect_download() as d:
        p.click(f"text=Baixar {'GeoJSON' if tipo == 'geojson' else tipo.upper()}")
    t = open(d.value.path(), encoding="utf-8-sig").read()
    if tipo == "geojson":
        from shapely.geometry import shape
        g = json.loads(t)
        assert g["features"][0]["id"] == "b0780" and shape(g["features"][0]["geometry"]).is_valid and "ODbL" in g["aviso"]
    elif tipo == "kml":
        import xml.dom.minidom
        assert len(xml.dom.minidom.parseString(t).getElementsByTagName("Polygon")) == 2
    else:
        assert t.splitlines()[1].startswith("b0780;Jardim Paulista;")


def test_importa_geojson_e_recusa_lixo(nova, tmp_path):
    n = nova()
    p = n.abrir()
    p.click("#abas [data-id=medir]")
    for conteudo, aviso in (("oi", "não é um GeoJSON nem um KML"), (json.dumps({"type": "Point", "coordinates": [330000, 7390000]}), "precisam estar em graus"),
                            (json.dumps({"type": "Polygon", "coordinates": [[[-46.7, -23.6], [-46.6, -23.6], [-46.6, -23.5], [-46.7, -23.6]]]}), "com 1 item")):
        f = tmp_path / "a.geojson"
        f.write_text(conteudo)
        with p.expect_file_chooser() as c:
            p.click("[data-acao=importar-geo]")
        c.value.set_files(str(f))
        p.wait_for_selector(f"#avisos >> text={aviso}")
    assert n.erros == []


def test_teclado(nova):
    n = nova()
    p = n.abrir()
    p.keyboard.press("/")
    assert p.evaluate("document.activeElement.id") == "q"
    p.keyboard.type("vila ma")
    p.wait_for_selector("#sugestoes li")
    p.wait_for_timeout(200)
    p.keyboard.press("ArrowDown")
    p.keyboard.press("ArrowDown")
    alvo = p.text_content("#sugestoes [aria-selected=true] b")
    p.keyboard.press("Enter")
    p.wait_for_function("t => document.querySelector('#conteudo h2').textContent === t", arg=alvo)


@pytest.mark.parametrize("l,a", [(320, 568), (360, 740), (375, 667), (390, 844), (412, 915), (430, 932), (768, 1024), (1024, 768), (1366, 768), (1440, 900), (1920, 1080), (844, 390)])
def test_sem_estouro_em_cada_largura(nova, l, a):
    toque = l < 1024
    n = nova("celular" if toque else "computador", viewport={"width": l, "height": a})
    p = n.abrir("#bairro=b0780")
    for aba in ("explorar", "camadas", "comparar", "morar", "medir"):
        p.click(f"#abas [data-id={aba}]")
        r = p.evaluate("""() => { const c = document.querySelector('#conteudo'), f = [];
          for (const e of c.querySelectorAll('*')) { if (e.closest('.rol')) continue; const b = e.getBoundingClientRect(), k = c.getBoundingClientRect(); if (b.width && (b.right > k.right + 1 || b.left < k.left - 1)) f.push(e.className || e.tagName); }
          return [document.documentElement.scrollWidth, c.scrollWidth - c.clientWidth, f]; }""")
        assert r[0] <= l and r[1] <= 0 and r[2] == [], (aba, r)
    b = p.locator("#abas button").first.bounding_box()
    assert b["height"] >= 44 and b["width"] >= 44
    assert n.erros == []


def test_gaveta_arrasta_e_volta(nova):
    n = nova("celular")
    p = n.abrir("#bairro=b0780")
    topo = lambda: p.evaluate("document.querySelector('#painel').getBoundingClientRect().top")  # noqa: E731
    p.wait_for_timeout(500)
    meio = topo()
    p.click("#alca")
    p.wait_for_timeout(500)
    assert topo() < 120 < meio
    b = p.locator("#alca").bounding_box()
    p.mouse.move(195, b["y"] + 8)
    p.mouse.down()
    for y in range(int(b["y"]), 760, 40):
        p.mouse.move(195, y)
    p.wait_for_timeout(300)
    p.mouse.up()
    p.wait_for_timeout(500)
    assert topo() > meio + 100


def test_uso_prolongado_nao_acumula(nova):
    n = nova()
    p = n.abrir()
    for i in range(1, 41):
        p.evaluate("i => { location.hash = '#bairro=b' + String(i * 40).padStart(4, '0'); }", i)
        p.wait_for_timeout(30)
    p.wait_for_timeout(800)
    assert p.locator(".maplibregl-marker").count() <= 1
    sel = p.evaluate("""() => { const m = window.bairrosSP.mapa.map; let k = 0; for (let i = 1; i <= 1854; i++) if (m.getFeatureState({source:'bairros', id:i}).sel) k++; return k; }""")
    assert sel == 1 and n.erros == []


# --- regressões achadas na revisão independente ---
def perto_na_url(url, lon, lat, tol=.004):
    """Procura qualquer par de números da URL perto da posição privada."""
    n = [float(x) for x in re.findall(r"-?\d+\.\d+", url)]
    return any(abs(a - lat) < tol for a in n) and any(abs(a - lon) < tol for a in n)


@pytest.mark.parametrize("tela", ["computador", "celular"])
def test_link_nunca_leva_posicao_privada(nova, tela):
    casa = [-46.65873, -23.56412]
    n = nova(tela, geolocation={"longitude": casa[0], "latitude": casa[1]}, permissions=["geolocation", "clipboard-read", "clipboard-write"])
    p = n.abrir()
    p.evaluate("() => { delete Navigator.prototype.share; }")
    p.click("[data-acao=localizar]")
    p.wait_for_selector("text=Você está em")
    p.wait_for_timeout(2500)
    assert not perto_na_url(p.url, *casa), p.url
    p.locator("#conteudo [data-acao=compartilhar]").click()
    p.wait_for_selector("text=Link copiado")
    assert not perto_na_url(p.evaluate("navigator.clipboard.readText()"), *casa)
    p.evaluate("c => localStorage.setItem('bairros-sp:pontos', JSON.stringify([{id:'a', nome:'Casa', tipo:'casa', ponto:c}]))", casa)
    p.goto(n.site + "?r")
    n.pronto()
    p.click("#abas [data-id=morar]")
    p.click("#conteudo [data-acao=ir]")
    p.wait_for_timeout(2500)
    assert not perto_na_url(p.url, *casa), p.url
    p.click("[data-acao=raio-ponto]")
    p.wait_for_timeout(2500)
    assert "mapa=" not in p.url


def test_voltar_move_o_mapa(nova):
    n = nova()
    p = n.abrir()
    centro = lambda: p.evaluate("window.bairrosSP.mapa.map.getCenter().lat")  # noqa: E731
    n.escolher("moema")
    p.wait_for_timeout(1800)
    m = centro()
    n.escolher("santana")
    p.wait_for_timeout(1800)
    assert abs(centro() - m) > .05
    p.go_back()
    p.wait_for_timeout(1800)
    assert n.titulo() == "Moema" and abs(centro() - m) < .002


def test_enter_rapido_usa_o_texto_atual(nova):
    n = nova()
    p = n.abrir()
    n.buscar("santana")
    p.focus("#q")
    p.keyboard.press("Control+a")
    p.keyboard.type("moema", delay=0)
    p.keyboard.press("Enter")
    p.wait_for_selector("#conteudo h2:text-is('Moema')")


def test_csv_com_valores_brasileiros_e_coordenada_ruim(nova, tmp_path):
    n = nova()
    p = n.abrir()
    f = tmp_path / "a.csv"
    f.write_text("nome;latitude;longitude;aluguel;condominio;iptu\nA;-235614;-46,65;2.500;R$ 900,00;abc\n", encoding="utf-8")
    p.click("#abas [data-id=morar]")
    with p.expect_file_chooser() as c:
        p.click("[data-acao=importar-imoveis]")
    c.value.set_files(str(f))
    p.wait_for_selector("text=2 valores não foram entendidos")
    assert "3.400" in p.text_content("#conteudo .item")
    p.reload()
    n.pronto()
    n.escolher("jardins")
    p.wait_for_selector("h2:text-is('Jardins')")
    assert n.erros == []


def test_formulario_sobrevive_a_marcar_no_mapa_e_escape(nova):
    n = nova()
    p = n.abrir("#mapa=-23.5692,-46.6579,15")
    p.click("#abas [data-id=morar]")
    p.click("[data-acao=novo-imovel]")
    p.fill("[name=nome]", "Apê")
    p.click("[data-acao=marcar-imovel]")
    p.fill("[name=aluguel]", "3000")
    n.tocar(-46.655, -23.5692)
    assert p.input_value("[name=nome]") == "Apê" and p.input_value("[name=aluguel]") == "3000"
    p.keyboard.press("Escape")
    p.focus("[name=nome]")
    p.keyboard.press("Escape")
    assert p.input_value("[name=nome]") == "Apê"
    p.click("button[type=submit]")
    assert "Apê" in p.text_content("#conteudo .item") and n.erros == []


def test_camada_desligada_antes_de_baixar(nova):
    import time
    n = nova()
    n.p.route("**/ciclovias.geojson", lambda r: (time.sleep(1.2), r.continue_()))
    p = n.abrir()
    p.click("#abas [data-id=camadas]")
    p.evaluate("""() => { const c = document.querySelector('input[data-id=ciclovias]'); c.checked = true; c.dispatchEvent(new Event('change', {bubbles: true})); c.checked = false; c.dispatchEvent(new Event('change', {bubbles: true})); }""")
    p.wait_for_timeout(3500)
    assert p.evaluate("!window.bairrosSP.mapa.map.getSource('op-ciclovias')")


def test_medicao_e_juncao_nao_deixam_sobras(nova):
    n = nova()
    p = n.abrir("#comparar=b0780&mapa=-23.5692,-46.6579,14.5")
    pontos = "window.bairrosSP.mapa.map.getStyle().sources['des-medida'].data.features.length"
    p.click("#abas [data-id=medir]")
    p.click("[data-acao=medir-distancia]")
    n.tocar(-46.655, -23.569)
    n.tocar(-46.650, -23.569)
    p.click("#abas [data-id=camadas]")
    assert p.evaluate(pontos) == 0
    p.click("#abas [data-id=medir]")
    p.click("[data-acao=juntar]")
    n.tocar(-46.6579, -23.5692)
    p.click("[data-acao=concluir]")
    p.click("[data-acao=juntar]")
    p.click("[data-acao=cancelar]")
    assert p.evaluate("window.bairrosSP.E.juntar") == [780]


def test_foco_nao_se_perde(nova):
    n = nova()
    p = n.abrir()
    n.escolher("moema")
    p.wait_for_selector("h2:text-is('Moema')")
    assert p.evaluate("document.activeElement.tagName") == "H2"
    p.focus("[data-acao=favorito]")
    p.keyboard.press("Enter")
    assert p.evaluate("document.activeElement.dataset.acao") == "favorito"


@pytest.mark.parametrize("conteudo", ['{"type":"FeatureCollection","features":[{"type":"Feature","geometry":{"type":"Point","coordinates":["a",null]}}]}',
                                      '<kml><Placemark><Point></Point></Placemark></kml>', '{"type":"Feature","geometry":{"type":"Polygon","coordinates":[[]]}}'])
def test_arquivo_defeituoso_tem_aviso_claro(nova, tmp_path, conteudo):
    n = nova()
    p = n.abrir()
    p.click("#abas [data-id=medir]")
    f = tmp_path / ("a.kml" if conteudo.startswith("<") else "a.geojson")
    f.write_text(conteudo)
    with p.expect_file_chooser() as c:
        p.click("[data-acao=importar-geo]")
    c.value.set_files(str(f))
    p.wait_for_selector("#avisos >> text=/incompleta|não tem|inválida/")
    assert p.locator("[data-acao=limpar-geo]").count() == 0
