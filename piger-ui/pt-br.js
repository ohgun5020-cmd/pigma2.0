// Both the manifest iframe and Figma notifications must work offline. Never
// rewrite a substring of a layer name, an API key, or user-entered text.
function createPigerPortuguese(catalog) {
  const normalize = value => String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  const matches = value => /^(?:pt(?:[-_\s]|$)|portugu[eê]s)/i.test(normalize(value));
  const phrases = new Map(Object.entries(catalog));
  const term = word => phrases.get(word) || word;
  const skipped = n => n ? " · Ignorados: " + n : "";
  const counters = [
    [/^(\d+) PSD left$/, "Saldo: $1 PSD"],
    [/^1 uses$/, "1 uso"],
    [/^(\d+) uses$/, "$1 usos"],
    [/^(\d+) needed$/, "Necessários: $1"],
    [/^(\d+) needed, but only (\d+) left\.$/, "Necessários: $1. Saldo: $2."],
    [/^(\d+)d (\d+)h left$/, "Restam $1 d e $2 h"],
    [/^1d left$/, "Resta 1 dia"],
    [/^(\d+)d left$/, "Restam $1 dias"],
    [/^(\d+)h (\d+)m left$/, "Restam $1 h e $2 min"],
    [/^1h left$/, "Resta 1 h"],
    [/^(\d+)h left$/, "Restam $1 h"],
    [/^1m left$/, "Resta 1 min"],
    [/^(\d+)m left$/, "Restam $1 min"],
    [/^(.+) · (\d+) candidates$/, "$1 · Opções: $2"],
    [/^Images (\d+) · Used paints (\d+) · Duplicates (\d+) · Skipped (\d+)$/, "Imagens: $1 · Usos: $2 · Duplicatas: $3 · Ignoradas: $4"],
    [/^(.+) · (.+) · Used (\d+)x · (.+)$/, "$1 · $2 · Usos: $3 · $4"],
    [/^Original image (\d+)\/(\d+)$/, "Imagem original $1/$2"],
    [/^Estimated (.+)$/, "Estimativa: $1"],
    [/^Current (.+) → (.+)$/, "Atual: $1 → $2"],
    [/^Generating prompt\.\.\. (\d+)s$/, "Gerando instrução… $1 s"],
    [/^Delete (\d+) hidden layers\. This may remove (\d+) total nodes including children\. Continue\?$/, "Excluir camadas ocultas ($1)? Até $2 itens podem ser removidos, incluindo os internos."],
    [/^Delete (\d+) hidden layers\. Continue\?$/, "Excluir as camadas ocultas ($1)?"],
    [/^Targets (\d+), skipped (\d+)\. Example: (.+)$/, "Alvos: $1 · Ignorados: $2 · Exemplo: $3"],
    [/^Targets (\d+)\. Example: (.+)$/, "Alvos: $1 · Exemplo: $2"],
    [/^Selected (\d+) · Applied (\d+) · Skipped (\d+)$/, "Seleção: $1 · Aplicados: $2 · Ignorados: $3"],
    [/^Selected (\d+) · Applied (\d+)$/, "Seleção: $1 · Aplicados: $2"],
    [/^Applied (\d+)(?: · Skipped |, skipped )(\d+)$/, "Aplicados: $1 · Ignorados: $2"],
    [/^Applied (\d+)$/, "Aplicados: $1"],
    [/^Rendering AI video\.\.\. (\d+)%$/, "Renderizando vídeo com IA… $1%"],
    [/^(.+) · Target (.+) · (.+)$/, (_, name, target, rest) => term(name) + " · Destino: " + target + " · " + rest],
    [/^Update required\. Latest v([\w.-]+)\.$/, "Atualização obrigatória. Versão mais recente: v$1."],
    [/^Update available: v([\w.-]+)\.$/, "Atualização disponível: v$1."],
    [/^PSD ready: (\d+) layers, (\d+) editable text layers$/, "PSD pronto · Camadas: $1 · Textos editáveis: $2"],
    [/^(\d+) PSD files are ready\. The download will be packaged as a ZIP archive\.$/, "PSDs prontos: $1. Os arquivos serão baixados em ZIP."],
    [/^(\d+) roots selected: (\d+) PSD layers, (\d+) editable text layers, (\d+) preserved groups\.$/, "Seleção: $1 · Camadas: $2 · Textos editáveis: $3 · Grupos: $4"],
    [/^"(.+)" is ready: (\d+) PSD layers, (\d+) editable text layers, (\d+) preserved groups\.$/, "“$1” pronto · Camadas: $2 · Textos editáveis: $3 · Grupos: $4"],
    [/^Export failed for "(.+)" \((\d+)\/(\d+)\): (.+)$/, (_, name, i, n, err) => "Falha ao exportar “" + name + "” (" + i + "/" + n + "): " + term(err)],
    [/^긴 PSD를 섹션 기준 (\d+)개 프레임으로 나눠 순차 생성합니다\.$/, "Exportando o PSD em $1 quadros, um por seção."],
    [/^긴 PSD를 (\d+)개 구간으로 나눠 순차 생성합니다\.$/, "Exportando o PSD em $1 partes."],
    [/^Unlocked locked layers \((\d+)\)(?:, skipped (\d+))?$/, (_, n, s) => "Camadas desbloqueadas: " + n + skipped(s)],
    [/^연결된 컴포넌트 해제 완료 \((\d+)개\)(?:, (\d+)개 건너뜀)?(?:, (\d+)개 남음)?$/, (_, n, s, r) => "Componentes desvinculados: " + n + skipped(s) + (r ? " · Restantes: " + r : "")],
    [/^오토레이아웃 (\d+)개를 해제했습니다\.(?: (\d+)개 건너뜀\.)?$/, (_, n, s) => "Layouts automáticos removidos: " + n + skipped(s)],
    [/^숨겨진 레이어 정리 완료 \((\d+)개 (?:레이어 제거|삭제)\)(?:, (\d+)개 건너뜀)?$/, (_, n, s) => "Camadas ocultas excluídas: " + n + skipped(s)],
    [/^프레임 가이드 (\d+)개를 지웠습니다\.(?: (\d+)개 건너뜀\.)?$/, (_, n, s) => "Guias removidas: " + n + skipped(s)],
    [/^레이어 이름 (\d+)개 변경 완료(?:, (\d+)개 건너뜀)?$/, (_, n, s) => "Camadas renomeadas: " + n + skipped(s)],
    [/^프레임 (\d+)개로 나(?:눴|눠)습니다\.(?: 복제 실패 (\d+)개가 있습니다\.)?$/, (_, n, s) => "Quadros criados: " + n + (s ? " · Falhas ao duplicar: " + s : "")],
    [/^텍스트 레이어 (\d+)개 선택(?:, (\d+)개 제외)?$/, (_, n, s) => "Textos selecionados: " + n + skipped(s)],
    [/^텍스트 행간 (\d+)개를 조정했습니다\.$/, "Entrelinhas ajustadas: $1"],
    [/^텍스트 행간 (\d+)개 조정, (\d+)개 건너뜀$/, "Entrelinhas ajustadas: $1 · Ignorados: $2"],
    [/^텍스트 (\d+)개, 스타일 (\d+)건 정리 \/ (\d+)건 건너뜀$/, "Textos: $1 · Estilos ajustados: $2 · Ignorados: $3"],
    [/^텍스트 (\d+)개의 스타일 (\d+)건을 정리했습니다\.$/, "Textos: $1 · Estilos ajustados: $2"],
    [/^비슷한 색 (\d+)그룹, 색상 값 (\d+)개를 대표색으로 묶었습니다\.$/, "Grupos de cores: $1 · Cores ajustadas: $2"],
    [/^같은 색 레이어 (\d+)개를 선택했습니다\.$/, "Camadas selecionadas com a mesma cor: $1"],
    [/^비슷한 색 레이어 (\d+)개를 선택했습니다\.$/, "Camadas selecionadas com cores semelhantes: $1"],
    [/^버튼 텍스트 오토 사이즈 완료 \(조절 (\d+)개, 생성 (\d+)개(?:, 제외 (\d+)개)?\)$/, (_, n, c, s) => "Botões ajustados: " + n + " · Criados: " + c + skipped(s)],
    [/^픽셀 교정 완료 \((\d+)건 적용, (\d+)건 제외(?:, 주석 (\d+)건)?\)$/, (_, n, s, a) => "Ajustes de pixels: " + n + skipped(s) + (a ? " · Notas: " + a : "")],
    [/^기울기 보정 완료 \((\d+)개 적용(?:, (\d+)개 제외)?\)$/, (_, n, s) => "Inclinações ajustadas: " + n + skipped(s)],
    [/^기울기 정리 완료 \((\d+)개 정리(?:, (\d+)개 제외)?\)$/, (_, n, s) => "Inclinações redefinidas: " + n + skipped(s)],
    [/^라운드 값 적용 (\d+)개(?:, 제외 (\d+)개)?$/, (_, n, s) => "Cantos arredondados: " + n + skipped(s)],
    [/^(?:픽셀 퍼펙트|오타|디자인 진단) 주석 정리 완료 \((\d+)건 (?:삭제|제거)\)$/, "Notas removidas: $1"],
    [/^디자인 채팅 주석 (\d+)개를 남겼습니다\.$/, "Notas de design adicionadas: $1"],
    [/^(.+) 완료 \((\d+)개(?:, (\d+)개 건너뜀)?\)$/, (_, name, n, s) => term(name) + " · Criados: " + n + skipped(s)],
    [/^(.+) complete \((\d+) swatches created(?:, (\d+) skipped)?\)$/, (_, name, n, s) => term(name) + " · Amostras criadas: " + n + skipped(s)],
    [/^(.+?)(?: complete)? \((\d+) (?:applied|fill replaced|fill applied|layer created|group created)(?:, (\d+) unchanged)?(?:, (\d+) skipped)?\)$/, (_, name, n, k, s) => term(name) + " · Aplicados: " + n + (k ? " · Sem alteração: " + k : "") + skipped(s)],
    [/^Found (\d+) original images?\. You can download from the list\.(?: (\d+) duplicate uses? were prepared only once\.)?(?: (\d+) items? skipped\.)?$/, (_, n, d, s) => "Imagens originais para baixar: " + n + (d ? " · Duplicatas: " + d : "") + skipped(s)],
  ];

  const notices = [
    [/^(.+) · Basic trial$/, "$1 · Teste do Basic"],
    [/^(.+) connected\. Plan check complete\.$/, "Plano $1 verificado."],
    [/^Basic trial (.+)\. Basic menus are unlocked on the Free account\.$/, (_, time) => "Teste do Basic · " + (lookup(time) || time) + ". Ferramentas Basic disponíveis na conta Free."],
    [/^Basic trial (.+)\. Pro menus unlock on Pro\.$/, (_, time) => "Teste do Basic · " + (lookup(time) || time) + ". As ferramentas Pro exigem o plano Pro."],
    [/^Up to date on ([\w-]+)\.$/, "Versão atualizada ($1)."],
    [/^Open this URL in your browser: (.+)$/, "Abra este endereço no navegador: $1"],
    [/^Opened reference search: (.+)$/, "Busca de referências aberta: $1"],
    [/^"(.+)" is not ready for batch export\.$/, "“$1” ainda não está pronto para exportar em lote."],
    [/^"(.+)" could not separate its background cleanly, so it was flattened\.$/, "“$1” foi achatado porque não foi possível separar o fundo."],
    [/^"(.+)" could not keep its SVG\/vector data, so it fell back to a bitmap layer\.$/, "“$1” foi convertido em bitmap porque os dados vetoriais não puderam ser preservados."],
    [/^"(.+)" could not be reconstructed as a PSD mask\.$/, "Não foi possível recriar “$1” como máscara do PSD."],
    [/^"(.+)" uses masking and will export as a flattened bitmap layer\.$/, "“$1” usa máscara e será exportado como uma camada bitmap."],
    [/^"(.+)" uses Layer Blur, so it will preserve the blur as a Photoshop Smart Filter and rasterize the text instead of keeping an editable text layer\.$/, "“$1” usa desfoque de camada. O desfoque será um filtro inteligente no Photoshop e o texto será rasterizado."],
    [/^"(.+)" uses both layer and image-fill blend modes, so only the layer blend stayed editable in the PSD\.$/, "“$1” usa mesclagem na camada e na imagem. Apenas a mesclagem da camada permanece editável no PSD."],
    [/^Unable to encode (.+) preview in the browser UI\.$/, "Não foi possível codificar a prévia de $1 no navegador."],
    [/^(.+) generating extended background\.\.\.$/, "$1 está expandindo o fundo…"],
    [/^(.+) extending image\.\.\.$/, "$1 está expandindo a imagem…"],
    [/^(.+) retrying\.\.\.$/, "$1 está tentando novamente…"],
    [/^(.+) upscaling\.\.\.$/, "$1 está ampliando a imagem…"],
    [/^Preparing (GIF|APNG) at original resolution\.\.\.$/, "Preparando $1 na resolução original…"],
    [/^Preparing (GIF|APNG) conversion\.\.\.$/, "Preparando a conversão para $1…"],
    [/^(GIF|APNG) analyzing motion\.\.\. (.+)$/, "$1 · Analisando movimento… $2"],
    [/^(GIF|APNG) converting frames\.\.\. (.+)$/, "$1 · Convertendo quadros… $2"],
    [/^(GIF|APNG) conversion complete · Original resolution$/, "Conversão para $1 concluída · Resolução original"],
    [/^(GIF|APNG) conversion complete$/, "Conversão para $1 concluída"],
    [/^Could not complete (GIF|APNG) conversion\.$/, "Não foi possível converter para $1."],
    [/^(GIF|APNG) conversion was canceled\.$/, "Conversão para $1 cancelada."],
    [/^Local video selection for (GIF|APNG) conversion was canceled\.$/, "Seleção do vídeo para converter em $1 cancelada."],
    [/^Only video files such as MP4, MOV, or WEBM can be converted to (GIF|APNG)\.$/, "Somente vídeos como MP4, MOV ou WEBM podem ser convertidos para $1."],
    [/^Select a local video file and convert it to (GIF|APNG)\.$/, "Selecione um vídeo local para converter em $1."],
    [/^Convert video to (GIF|APNG)$/, "Converter vídeo em $1"],
    [/^Select the saved file for the recently generated (.+) to convert it right away\.$/, "Selecione o arquivo salvo de $1 para converter agora."],
    [/^Enter the (.+) API key in Settings > API Connection, then press Apply AI Settings\.$/, "Informe a chave de $1 em Ajustes > Conexão da API e clique em Aplicar ajustes de IA."],
    [/^(.+) · No API$/, (_, name) => term(name) + " · Sem API"],
    [/^(.+) prototype link\.$/, "Link do protótipo de $1."],
    [/^Reading (.+) file\.$/, "Lendo arquivo $1."],
    [/^(.+) typo review in progress$/, (_, name) => "Revisão ortográfica em andamento · " + term(name)],
    [/^(.+) · Current$/, (_, name) => term(name) + " · Atual"],
    [/^Original (.+) · Keeping original size is also handled as a restoration pass\.$/, "Original $1 · A restauração também é feita ao manter o tamanho original."],
    [/^(?:같은 색|비슷한 색) 후보를 찾았지만 선택할 수 없었습니다\.$/, "Não foi possível selecionar as cores encontradas."],
    [/^(?:같은 색|비슷한 색) 레이어를 찾지 못했습니다\.$/, "Não há camadas com essa cor."],
    [/^(.+) could not find an eligible (?:image, video, or component instance|layer or container|image layer) to apply\.$/, (_, name) => term(name) + " · Nenhuma camada compatível na seleção."],
    [/^(.+) could not create a composite layer\.$/, (_, name) => term(name) + " · Não foi possível criar a camada composta."],
  ];
  function applyPatterns(rules, key) {
    for (const [pattern, replacement] of rules) {
      if (pattern.test(key)) return key.replace(pattern, replacement);
    }
    return "";
  }
  function lookup(value) {
    const key = normalize(value);
    if (!key) return "";
    const exact = phrases.get(key);
    if (exact) return exact;
    if (key.length > 1200) return "";
    // Older tool buttons concatenate two independently translated labels.
    const parts = key.match(/^([^.]{1,95})\. (.+)$/);
    if (parts && phrases.has(parts[1]) && phrases.has(parts[2])) {
      return phrases.get(parts[1]) + ". " + phrases.get(parts[2]);
    }
    if (key.startsWith("Cached: ")) {
      const cached = key.slice(8);
      const status = phrases.get(cached) || applyPatterns(counters, cached);
      return status ? "Em cache: " + status : "";
    }
    return (/\d/.test(key) && applyPatterns(counters, key)) || applyPatterns(notices, key);
  }
  function labels(source) {
    return Object.fromEntries(Object.entries(source).map(([key, value]) => [
      key, typeof value === "string" ? lookup(value) || value :
        value && typeof value === "object" ? labels(value) : value,
    ]));
  }
  return { matches, lookup, labels };
}
