// Short labels for 270px. Longer, contextual messages still use the product's translator.
// Each row is key | Korean | English | Spanish | Japanese | Simplified Chinese | Brazilian Portuguese.
const pbLocales = ["ko", "en", "es", "ja", "zh-CN", "pt-BR"];
const pbLines = `pgToolSearch|도구 검색|Search tools|Buscar|ツール検索|搜索工具|Buscar ferramentas
pgAllHeading|모든 편집 도구|All tools|Herramientas|すべてのツール|全部工具|Todas as ferramentas
pgPick|고정|Pin|Fijar|固定|固定|Fixar
pgPaid|유료|Paid|De pago|有料|付费|Pago
pgPsdTab|PSD 변환|Export PSD|Exportar PSD|PSD 変換|PSD 转换|Exportar PSD
pgEditTab|편집하기|Edit|Editar|編集|编辑|Editar
pgExportPsd|PSD 변환하기|Export PSD|Exportar PSD|PSD に変換|转换为 PSD|Criar PSD
pgPickCanvas|캔버스에서 한 개 이상 선택|Pick one or more on canvas|Selecciona en el lienzo|キャンバスで 1 件以上選択|在画布上选择至少一个|Selecione no canvas
pgExportOptions|내보내기 옵션|Export options|Opciones|書き出し設定|导出选项|Opções
pgLeft|{n}회 남음|{n} left|Quedan {n}|残り {n} 回|剩余 {n} 次|Saldo: {n}
pgUnlimited|무제한|Unlimited|Sin límite|無制限|不限次数|Ilimitado
pgQuotaCheck|이용 횟수를 확인하고 있어요.|Checking export allowance…|Verificando el saldo…|残りの回数を確認しています。|正在检查剩余次数…|Verificando o saldo de exportações…
pgWait|확인 중…|Checking…|Comprobando…|確認中…|检查中…|Verificando…
pgServer|서버 확인|Checking server|Verificando servidor|サーバー確認中|检查服务器|Verificando servidor
pgAnalyzing|레이어 분석|Analyzing layers|Analizando capas|レイヤー解析中|分析图层|Analisando camadas
pgWriting|PSD 생성|Creating PSD|Creando PSD|PSD 作成中|生成 PSD|Criando PSD
pgSaving|저장 준비|Preparing to save|Preparando archivo|保存準備中|准备保存|Preparando arquivo
pgSaveReady|저장 준비 완료|Ready to save|Listo para guardar|保存の準備完了|已可保存|Pronto para salvar
pgReorder|드래그로 순서 변경|Drag to reorder|Arrastra para ordenar|ドラッグで並べ替え|拖动排序|Arraste para reordenar
pgMoveUp|위로 이동|Move up|Subir|上に移動|上移|Mover para cima
pgMoveDown|아래로 이동|Move down|Bajar|下に移動|下移|Mover para baixo
pgLimit|이용 한도 도달|Limit reached|Límite alcanzado|上限に達しました|已达上限|Limite atingido
pgNoCredit|남은 횟수가 없어요. 플랜을 확인하세요.|No exports left. Check your plan.|Sin saldo. Revisa tu plan.|残り 0 回です。プランをご確認ください。|次数已用完，请查看套餐。|Sem exportações disponíveis. Confira seu plano.
pgShort|횟수 부족|Not enough credits|Saldo insuficiente|残り回数が不足|剩余次数不足|Saldo insuficiente
pgNeed|{n}회 필요|{n} needed|Se necesitan {n}|{n} 回必要|需要 {n} 次|Necessário: {n}
pgNoAccess|로그인을 확인해 주세요.|Check your sign-in.|Revisa tu sesión.|ログインを確認してください。|请检查登录状态。|Confira seu login.
pgQuotaError|이용량 확인 실패 · 다시 시도하세요.|Couldn’t check usage. Try again.|No se pudo verificar. Reintenta.|利用状況を確認できません。再試行してください。|无法检查用量，请重试。|Falha ao consultar o uso. Tente de novo.
pgTimeout|응답이 늦어요. 다시 시도하세요.|Request timed out. Try again.|Tiempo agotado. Reintenta.|時間切れです。再試行してください。|请求超时，请重试。|Tempo esgotado. Tente de novo.
pgChanged|선택이 바뀌었어요. 다시 확인하세요.|Selection changed. Check it first.|Cambió la selección. Revísala.|選択が変わりました。ご確認ください。|选择已更改，请确认。|A seleção mudou. Confira antes de continuar.
pgRetry|다시 시도|Try again|Reintentar|再試行|重试|Tentar de novo
pgTabGroup|작업 선택|Workspace|Área de trabajo|作業の選択|选择操作|Área de trabalho
pgChoosePinsHint|고정한 도구가 여기에 표시돼요|Pinned tools appear here|Aquí verás las herramientas fijadas|固定したツールをここに表示|已固定的工具会显示在这里|As ferramentas fixadas aparecem aqui
pgFindName|도구 이름으로 찾기|Search by name|Buscar por nombre|名前で検索|按名称搜索|Buscar por nome
pgAll|모든 도구|All tools|Ver todo|全ツール|全部工具|Todas
pgSavePSD|PSD 저장|Save PSD|Guardar PSD|PSD保存|保存 PSD|Salvar PSD
pgResults|검색 결과|Results|Resultados|検索結果|搜索结果|Resultados
pgSeeAll|전체 보기|View all|Ver todo|すべて表示|查看全部|Ver tudo
pgEnter|Enter로 실행|Press Enter|Pulsa Intro|Enterで実行|按 Enter 执行|Pressione Enter
pgChoosePins|고정할 도구 선택|Pin tools|Elige para fijar|固定するツール|选择固定工具|Fixar ferramentas
pgPinHelp|한 번 더 누르면 고정이 풀립니다|Press again to unpin|Pulsa de nuevo para soltar|もう一度押すと固定を解除します|再次点击可取消固定|Toque de novo para desafixar
pgFinish|완료|Done|Listo|完了|完成|Pronto
pgGroups|기능별 보기|Categories|Categorías|カテゴリー|按类别查看|Categorias
pgManagePins|관리|Manage|Gestionar|管理|管理|Gerenciar
pgAddFavorite|자주 쓰는 도구 추가|Add favorite tools|Añadir favoritos|よく使うツールを追加|添加常用工具|Adicionar aos favoritos
hint_unlock|하위 레이어까지|Include nested layers|Incluye subcapas|子レイヤーもまとめて|包括嵌套图层|Inclui subcamadas
hint_detach|일반 프레임으로|Turn into frames|Convertir en marcos|通常のフレームに|转为普通画框|Converte em quadros
hint_autolayout|내부 자동 배치 해제|Remove nested layouts|Quitar autoajustes|内側の自動配置も解除|同时移除嵌套布局|Remove sublayouts
hint_deleteHidden|숨긴 레이어 정리|Remove hidden layers|Quitar capas ocultas|非表示レイヤーを削除|移除隐藏的图层|Exclui as ocultas
hint_guide|선택한 프레임만|Selected frame only|Solo marco elegido|選択フレームのみ|仅清除所选画框|Só o quadro atual
hint_rename|찾아서 일괄 변경|Find and replace|Buscar y reemplazar|一括検索・置換|批量查找替换|Busca e substitui
hint_comment|답글도 같은 위치에|Keep replies in place|Conservar respuestas|返信も同じ位置に|保留回复和位置|Mantém as respostas
hint_split|긴 프레임을 구간별로|Slice long frames|Cortar marcos largos|長いフレームを分割|分段切开长画框|Corta quadros longos
hint_pixel|좌표·크기를 정수로|Snap to whole pixels|Usar píxeles enteros|位置とサイズを整数に|坐标尺寸取整|Ajusta à grade de pixels
hint_buttonSize|글자에 맞춰 여백 조절|Fit padding to text|Ajustar márgenes|文字に合わせて余白調整|按文字调整内边距|Ajusta ao texto
hint_skew|기울기·회전 조절|Tilt and rotate|Inclinar y girar|傾きと回転を調整|调整倾斜和旋转|Inclina e gira
hint_radius|크기에 맞춰 자동 조절|Fit corners to size|Adaptar al tamaño|サイズに合わせて調整|按尺寸调整圆角|Ajusta ao tamanho
hint_borders|색과 두께를 겹치기|Layer up to 5 strokes|Hasta 5 bordes|線を5本まで重ねる|叠加最多五层描边|Até 5 bordas
hint_responsiveTable|표와 카드 동시 생성|Tables and cards|Tabla y tarjetas|表とカードを作成|生成表格和卡片|Tabela e cartões
hint_colors|유사색을 대표색으로|Unify similar colors|Unificar tonos|近い色を一色に|相近颜色归为一色|Une tons parecidos
hint_textStyle|크기·행간·색 통일|Unify type styles|Unificar estilos|文字サイズ・行間・色|统一字号行距和颜色|Unifica os estilos
hint_selectText|하위 텍스트만 선택|Text layers only|Solo capas de texto|文字レイヤーのみ|仅选中文字图层|Só camadas de texto
hint_typo|원문 유지·오타 표시|Flag without editing|Marcar sin cambiar|原文を残して指摘|只标记不改原文|Marca sem alterar
hint_fix|오타 찾아 바로 수정|Apply fixes directly|Corrección directa|誤字を検出し自動修正|自动查找并修改|Corrige no texto
hint_translate|레이어에 번역 적용|Translate in place|Traducir en la capa|レイヤー内で翻訳|原位替换译文|Traduz no local
hint_ocr|이미지를 글자 레이어로|Image to text layer|Imagen a texto|画像から文字レイヤーへ|图片转文字图层|Imagem em texto
hint_highlight|선택한 구절만 강조|Mark selected words|Resaltar selección|選択した部分だけ強調|只强调选中的文字|Realça a seleção
hint_lineHeight|언어·크기별 자동 조절|Fit to script and size|Ajustar al texto|文字種とサイズで調整|按语种和字号调整|Ajusta à fonte
hint_clearTypo|검수 표시만 제거|Only PIGER notes|Solo notas de PIGER|校正の注釈のみ削除|仅移除校对标注|Só notas do PIGER
hint_crop|투명 여백 정리|Trim transparent areas|Recortar márgenes|透明な余白をカット|裁去透明边距|Corta transparências
hint_originalSize|잘린 부분까지 복원|Restore full image|Restaurar imagen|切り抜きも元に戻す|恢复完整原图|Restaura o tamanho
hint_original|중복 없이 내려받기|Skip duplicate files|Omitir duplicados|重複を除いて保存|去重后下载|Ignora duplicatas
hint_webp|화질과 용량을 보고 저장|Compare size and quality|Compara peso y calidad|画質と容量を確認|对比画质和大小|Tamanho e qualidade
hint_sharpen|윤곽·질감 강조|Bring out detail|Realzar detalles|輪郭と質感を強調|增强轮廓与纹理|Realça detalhes
hint_tone|밝기·화이트 밸런스|Light and white balance|Luz y balance de color|明るさと白色を補正|亮度与白平衡|Ajusta luz e branco
hint_palette|이미지로 팔레트 만들기|Build a palette|Crear una paleta|画像からパレット作成|从图片生成色板|Cria uma paleta
hint_reference|이미지·문구로 검색|Search by image or text|Por imagen o texto|画像・文章から探す|以图或文字搜索|Por imagem ou texto
hint_merge|원본 유지·PNG 한 장|New PNG, keep layers|PNG sin perder capas|元を残してPNGに統合|保留原层并生成PNG|PNG, mantém camadas
hint_gif|영상을 반복 GIF로|Make a looping GIF|Crear GIF en bucle|動画をループGIFに|视频转循环动图|Cria GIF em loop
hint_apng|영상을 움직이는 PNG로|Video to animated PNG|Vídeo a PNG animado|動画をアニメPNGに|视频转动态PNG|Vídeo em PNG animado
pgFile|선택 없음|No selection|Sin selección|未選択|未选择|Sem seleção
pgSaveZIP|ZIP 저장|Save ZIP|Guardar ZIP|ZIP保存|保存 ZIP|Salvar ZIP
pgHotkey|실행|Run|Ejecutar|実行|执行|Executar
pgTry|검색 결과가 없어요|No results|Sin resultados|結果なし|没有结果|Sem resultados
pgAgain|다시 저장|Re-export|Repetir|再出力|重新导出|Exportar de novo
pgSelectTools|고정할 도구 선택|Edit pins|Editar fijados|固定を編集|编辑固定项|Editar fixados
pgPanelHint|선택한 도구 미리보기|Tool preview|Vista previa|ツールプレビュー|工具预览|Prévia da ferramenta
tile_unlock|잠금 해제|Unlock|Desbloq.|ロック解除|解锁|Destravar
row_unlock|잠금 해제|Unlock layers|Desbloquear|ロック解除|解锁图层|Desbloquear
find_unlock|잠금 풀기|Unfreeze|Quitar bloqueo|ロックを外す|解除锁定|Destravar camadas
tile_detach|연결 해제|Detach|Desvinc.|切り離す|分离实例|Desvincular
row_detach|연결 해제|Detach|Desvincular|接続を解除|分离实例|Desvincular
find_detach|분리|Unlink|Separar|デタッチ|解除关联|Separar instâncias
tile_autolayout|오토 해제|Layout off|Sin layout|配置解除|移除布局|Sem layout
row_autolayout|오토 해제|Layout off|Quitar layout|自動配置解除|移除自动布局|Remover layout
find_autolayout|오토레이아웃|Auto layout|Autodiseño|オートレイアウト|自动布局|Layout automático
tile_deleteHidden|숨김 삭제|Del. hidden|Borr. ocult.|非表示削除|删除隐藏层|Del. ocultas
row_deleteHidden|숨김 삭제|Del. hidden|Borrar ocultas|非表示を削除|删除隐藏图层|Excluir ocultas
find_deleteHidden|숨김 레이어|Hidden|Eliminar ocultas|隠しレイヤー|清理隐藏层|Camadas ocultas
tile_guide|가이드 삭제|Del. guides|Borr. guías|ガイド削除|删除参考线|Tirar guias
row_guide|가이드 삭제|Clear guides|Borrar guías|ガイドを削除|删除参考线|Limpar guias
find_guide|가이드 제거|Remove guides|Eliminar guías|ガイド消去|清除辅助线|Remover guias
tile_rename|이름 변경|Rename|Renombrar|名前変更|重命名|Renomear
row_rename|이름 변경|Rename|Renombrar|名前を変更|重命名图层|Renomear
find_rename|레이어명|Find and replace|Reemplazar|リネーム|重命名|Localizar e substituir
tile_comment|댓글 복사|Comments|Coment.|コメント|复制评论|Copiar msg.
row_comment|댓글 복사|Comments|Comentarios|コメント複製|复制评论|Comentários
find_comment|코멘트|Copy comments|Copiar comentarios|コメントコピー|拷贝评论|Copiar comentários
tile_split|프레임 분할|Split frame|Dividir|枠を分割|拆分画框|Dividir
row_split|프레임 분할|Split frame|Dividir marco|枠を分割|拆分画框|Dividir quadro
find_split|프레임 나누기|Slice|Cortar marcos|フレーム分割|分割画框|Fatiar quadro
tile_pixel|픽셀 정렬|Snap pixels|Píxeles|画素揃え|对齐像素|Alinhar px
row_pixel|픽셀 정렬|Align pixels|Alinear píxel|画素揃え|对齐像素|Alinhar pixels
find_pixel|픽셀 맞춤|Pixel snap|Alinear a la cuadrícula|ピクセル整列|像素对齐|Ajustar à grade
tile_buttonSize|버튼 맞춤|Fit button|Aj. botón|ボタン調整|调整按钮|Botão
row_buttonSize|버튼 맞춤|Fit button|Ajustar botón|ボタン調整|调整按钮尺寸|Ajustar botão
find_buttonSize|버튼 크기|Resize button|Tamaño del botón|ボタンサイズ|按钮大小|Redimensionar botão
tile_skew|기울기|Fix skew|Inclinación|傾き|倾斜|Inclinação
row_skew|기울기|Fix skew|Inclinación|傾きを補正|校正倾斜|Inclinar e girar
find_skew|수평 보정|Straighten|Enderezar|斜め補正|拉直|Endireitar
tile_radius|둥글기|Radius|Redondear|角丸|圆角|Cantos
row_radius|둥글기|Corner radius|Redondear|角丸を調整|调整圆角|Raio do canto
find_radius|라운드|Round corners|Radio|角の丸み|半径|Arredondar cantos
tile_borders|테두리|Strokes|Bordes|多重線|多重描边|Bordas
row_borders|다중 테두리|Multi-stroke|Varios bordes|多重線|多重描边|Bordas múltiplas
find_borders|여러 테두리|Multi border|Contornos|縁取り|多层边框|Contornos
tile_responsiveTable|반응형 표|Table|Tabla|表作成|响应式表|Tabela
row_responsiveTable|반응형 표|Responsive table|Tabla adaptable|レスポンシブ表|响应式表格|Tabela responsiva
find_responsiveTable|엑셀 붙여넣기|Paste spreadsheet|Pegar datos|表を貼り付け|粘贴表格|Colar planilha
tile_colors|색 묶기|Group hues|Unir tonos|色を統合|合并颜色|Unir tons
row_colors|색 묶기|Group colors|Unir colores|色をまとめる|合并相似颜色|Agrupar cores
find_colors|색상 통합|Merge colors|Combinar colores|色統合|合并色彩|Mesclar cores
tile_textStyle|글자 스타일|Text styles|Estilos|文字書式|文本样式|Estilos
row_textStyle|글자 스타일|Text styles|Estilo de texto|文字書式|整理文本样式|Estilos de texto
find_textStyle|서체 정리|Typography|Tipografía|書体整理|整理字体|Tipografia
tile_selectText|글자 선택|Select text|Selec. texto|文字選択|选择文本|Só texto
row_selectText|글자 선택|Select text|Elegir texto|文字を選択|选择文本|Selecionar texto
find_selectText|텍스트 선택|Select type|Elegir todo el texto|テキスト選択|全选文字|Selecionar tipografia
tile_typo|오타 검수|Spellcheck|Ortografía|誤字確認|检查错字|Revisar
row_typo|오타 검수|Spellcheck|Ortografía|誤字チェック|检查错字|Ortografia
find_typo|맞춤법|Spelling|Revisar texto|校正|拼写检查|Revisar ortografia
tile_fix|오타 수정|Fix typos|Corregir|誤字修正|修正错字|Corrigir
row_fix|오타 수정|Fix typos|Corregir|誤字を修正|修正错字|Corrigir erros
find_fix|교정|Autocorrect|Autocorrección|自動修正|纠错|Correção automática
tile_translate|번역|Translate|Traducir|翻訳|翻译|Traduzir
row_translate|번역|Translate|Traducir|翻訳|翻译文本|Traduzir
find_translate|번역하기|Translation|Traducción|言語変換|翻译文字|Tradução
tile_ocr|문자 추출|OCR|OCR|文字抽出|提取文字|Ler texto
row_ocr|문자 추출|Extract text|Extraer texto|文字を抽出|提取图片文字|Extrair texto
find_ocr|글자 인식|Recognize text|Reconocer texto|文字認識|文字识别|Reconhecer texto OCR
tile_highlight|강조|Highlight|Resaltar|強調|高亮|Realçar
row_highlight|강조|Highlight|Resaltar|文字を強調|高亮文本|Realçar texto
find_highlight|형광펜|Marker|Marcador|ハイライト|荧光笔|Marcador
tile_lineHeight|행간|Line height|Interlínea|行間|行高|Entrelinhas
row_lineHeight|행간|Line height|Interlineado|行間を調整|调整行高|Entrelinhas
find_lineHeight|줄 간격|Line spacing|Espaciado|行送り|行距|Altura da linha
tile_clearTypo|주석 삭제|Clear notes|Borr. notas|注釈削除|删除标注|Tirar notas
row_clearTypo|주석 삭제|Clear notes|Borrar notas|注釈を削除|删除错字标注|Limpar notas
find_clearTypo|메모 삭제|Remove notes|Eliminar notas|メモ削除|清理批注|Excluir anotações
tile_crop|영역 맞춤|Fit bounds|Área visible|範囲調整|适配区域|Recortar
row_crop|영역 맞춤|Fit bounds|Área visible|範囲を調整|适配可见区域|Ajustar limites
find_crop|자르기|Crop to view|Recortar|切り抜き|裁切|Cortar área visível
tile_originalSize|원본 크기|Orig. size|Tam. orig.|原寸に戻す|原图尺寸|Tam. orig.
row_originalSize|원본 크기|Original size|Tamaño orig.|原寸に戻す|恢复原始大小|Tam. original
find_originalSize|원래 크기|Reset size|Tamaño original|原寸|原始尺寸|Restaurar tamanho
tile_original|원본 저장|Save orig.|Guardar|元画像保存|保存原图|Salvar orig.
row_original|원본 저장|Save original|Guardar orig.|元画像を保存|保存原图|Salvar original
find_original|원본 내보내기|Export originals|Exportar original|原画像保存|导出原图|Baixar originais
tile_webp|WebP 저장|WebP|WebP|WebP 保存|存为 WebP|WebP
row_webp|WebP 저장|Save WebP|Guardar WebP|WebP 保存|保存 WebP|Salvar WebP
find_webp|웹용 이미지 저장|Export WebP|Exportar WebP|WebP 書き出し|导出 WebP|Exportar WebP
tile_sharpen|선명도|Sharpen|Enfocar|シャープ|锐化|Nitidez
row_sharpen|선명도|Sharpen|Enfocar|シャープ補正|锐化图片|Ajustar nitidez
find_sharpen|선명하게|Enhance|Nitidez|鮮明化|清晰度|Aumentar nitidez
tile_tone|색감 보정|Auto color|Color auto.|色補正|自动调色|Cor auto.
row_tone|색감 보정|Auto color|Color auto.|色を自動補正|自动调色|Cor automática
find_tone|화이트 밸런스|White balance|Balance de blancos|ホワイトバランス|白平衡|Balanço de branco
tile_palette|색상 추출|Pick colors|Paleta|色を抽出|提取颜色|Paleta
row_palette|색상 추출|Pick colors|Extraer color|色を抽出|提取颜色|Extrair cores
find_palette|팔레트|Palette|Paleta|スポイト|取色器|Paleta
tile_reference|참고 검색|Find refs|Ver refs.|画像検索|查找参考图|Referências
row_reference|참고 검색|Find refs|Buscar refs.|参考画像検索|查找参考图|Referências
find_reference|레퍼런스|Image search|Imágenes similares|類似画像|以图搜图|Buscar por imagem
tile_merge|합치기|Merge|Combinar|画像統合|合并图片|Mesclar
row_merge|합치기|Merge images|Unir fotos|画像を統合|合并图片|Unir imagens
find_merge|병합|Stitch|Unir imágenes|画像結合|拼接图片|Juntar imagens
tile_gif|GIF 변환|To GIF|Crear GIF|GIF変換|转为 GIF|Criar GIF
row_gif|GIF 변환|Video to GIF|Crear GIF|GIFに変換|转为 GIF|Vídeo em GIF
find_gif|동영상 GIF|Animated GIF|GIF animado|GIF化|GIF动图|GIF animado
tile_apng|APNG 변환|To APNG|Crear APNG|APNG変換|转为 APNG|Criar APNG
row_apng|APNG 변환|To APNG|Crear APNG|APNGに変換|转为 APNG|Vídeo em APNG
find_apng|동영상 APNG|Animated PNG|PNG animado|APNG化|APNG动图|PNG animado
fileReady|{n} 파일이 준비됐어요|{n} ready|{n} listo|{n} の準備ができました|{n} 已就绪|{n} pronto
saveFile|{n} 저장|Save {n}|Guardar {n}|{n} を保存|保存 {n}|Salvar {n}
presets|작업별 설정|Export presets|Ajustes rápidos|プリセット|导出预设|Predefinições
photoshop|포토샵|Photoshop|Photoshop|Photoshop|Photoshop|Photoshop
motion|모션용|Motion|Vídeo|動画用|视频|Animação
handoff|공유용|Handoff|Entrega|共有用|交付|Entrega
photoshopHint|PSD · 편집 가능한 텍스트와 스마트 오브젝트|PSD · Editable text and Smart Objects|PSD · Texto editable y objetos inteligentes|PSD · 編集可能な文字とスマートオブジェクト|PSD · 可编辑文本和智能对象|PSD · Texto editável e objetos inteligentes
motionHint|PSD · 텍스트와 이미지를 비트맵으로 저장|PSD · Text and images as bitmaps|PSD · Texto e imágenes en mapa de bits|PSD · 文字と画像をビットマップで保存|PSD · 文字和图片均转为位图|PSD · Texto e imagens em bitmap
handoffHint|PSD + PNG · 편집 가능한 텍스트와 스마트 오브젝트|PSD + PNG · Editable text and Smart Objects|PSD + PNG · Texto editable y objetos inteligentes|PSD + PNG · 編集可能な文字とスマートオブジェクト|PSD + PNG · 可编辑文本和智能对象|PSD + PNG · Texto editável e objetos inteligentes
rasterCount|이미지로 저장된 텍스트 {n}개|Text layers saved as images · {n}|Textos guardados como imagen · {n}|画像になったテキスト · {n} 件|已转为图像的文本 · {n} 层|Textos salvos como imagem · {n}
viewChanged|해당 레이어 보기|View layers|Ver capas|レイヤーを表示|查看图层|Ver camadas
rasterHint|이 레이어는 포토샵에서 글자를 직접 수정할 수 없어요.|You can’t edit this text with the Type tool in Photoshop.|Estos textos no se pueden editar con la herramienta Texto de Photoshop.|Photoshop の文字ツールでは編集できません。|无法使用 Photoshop 文字工具编辑这些文本。|Esse texto não pode ser editado com a ferramenta Texto no Photoshop.
moreChanged|외 {n}개|{n} more|{n} más|ほか {n} 件|另有 {n} 层|Mais {n}
returnExport|내보내기 설정|Export options|Opciones de exportación|書き出し設定|导出设置|Opções de exportação
building|파일 생성 중|Creating file|Creando archivo|ファイル作成中|正在创建文件|Criando arquivo
savedHelp|저장이 시작되지 않았다면 아래 버튼을 누르세요.|If the download didn’t start, use the button below.|Si la descarga no se inició, usa el botón de abajo.|保存が始まらない場合は下のボタンを押してください。|如未开始下载，请点击下方按钮。|Se o download não começar, use o botão abaixo.
exported|내보낸 항목 {n}개|Items exported · {n}|Elementos exportados · {n}|書き出し件数 · {n}|已导出 {n} 项|Itens exportados · {n}
fallbackPsd|대체 PSD {n}개 포함|Fallback PSDs · {n}|PSD alternativos · {n}|代替 PSD · {n} 件|含 {n} 个备用 PSD|PSDs alternativos · {n}
email|이메일|Email|Correo|メール|电子邮箱|E-mail
password|비밀번호|Password|Contraseña|パスワード|密码|Senha
planTitle|요금제|Plan|Plan|プラン|套餐|Plano
linkState|연동|Connection|Conexión|接続|连接|Conexão
manage|계정 관리|Manage account|Gestionar cuenta|アカウント管理|账户管理|Gerenciar conta
guestHint|이메일은 여기서, Google 로그인과 결제는 웹에서 진행하세요.|Sign in here with email. Use the web for Google and billing.|Accede aquí con tu correo. Para Google y pagos, usa la web.|メールはここで、Google ログインと支払いはウェブで行います。|可在此用邮箱登录。Google 登录和付款请前往网页。|Entre com e-mail aqui. Para usar o Google ou gerenciar pagamentos, acesse o site.
memberHint|로그인했습니다. 요금제와 남은 사용량을 확인하세요.|You’re signed in. Check your plan and usage below.|Sesión iniciada. Consulta tu plan y el uso disponible.|ログインしました。プランと残りの回数を確認できます。|已登录。可在下方查看套餐和剩余用量。|Sessão iniciada. Confira o plano e o uso abaixo.
adminHint|관리자 계정으로 로그인했습니다.|Signed in as an administrator.|Sesión de administrador iniciada.|管理者としてログインしました。|已作为管理员登录。|Sessão de administrador ativa.
admin|관리자|Admin|Admin|管理者|管理员|Admin
connected|연결됨|Connected|Conectado|接続済み|已连接|Conectado
connecting|연결 대기|Not connected|Sin conexión|接続待ち|等待连接|Desconectado
unchecked|미확인|Not checked|Sin verificar|未確認|未确认|Não verificado
afterLogin|로그인 후 확인|Sign in to view|Inicia sesión|ログイン後に確認|登录后查看|Entre para ver
unlimitedPsd|PSD 무제한|Unlimited PSDs|PSD ilimitados|PSD 無制限|PSD 不限量|PSDs ilimitados
leftPsd|PSD {n}회 남음|{n} PSD left|PSD restantes · {n}|PSD 残り {n} 回|PSD 剩余 {n} 次|Saldo: {n} PSD
quotaNote|무료 계정은 총 5회까지 사용할 수 있어요. 유료 월간과 연간 플랜은 매월 또는 매년 PSD 파일 수만큼 차감됩니다.|Free accounts get 5 PSDs in total. Paid plans count each PSD per month or year, based on billing period.|El plan gratuito incluye 5 PSD en total. En planes de pago, cada PSD cuenta en el ciclo mensual o anual.|無料は合計 5 回までです。有料プランでは月間または年間の枠から PSD ごとに差し引かれます。|免费账户共可导出 5 个 PSD。付费套餐按月或按年计算，每个 PSD 扣除一次。|O plano grátis inclui 5 PSDs no total. Nos planos pagos, a cota é mensal ou anual, conforme a cobrança.
pricing|요금제 보기|View plans|Ver planes|プランを見る|查看套餐|Ver planos
managePay|결제 관리|Manage billing|Gestionar pagos|支払い管理|管理账单|Gerenciar cobrança
providerKey|OpenAI API 키|OpenAI API key|Clave de OpenAI|OpenAI API キー|OpenAI API 密钥|Chave da API da OpenAI
geminiKey|Gemini API 키|Gemini API key|Clave de Gemini|Gemini API キー|Gemini API 密钥|Chave da API do Gemini
aiTools|AI 기능|AI tools|Funciones de IA|AI 機能|AI 功能|Ferramentas de IA
enableAi|AI 기능 사용|Enable AI|Activar IA|AI を使用|启用 AI|Ativar IA
saveAI|AI 설정 적용|Apply AI settings|Aplicar ajustes|AI 設定を適用|应用 AI 设置|Aplicar ajustes de IA
saveAiHint|변경 사항을 적용해 저장하세요.|Apply changes to save.|Aplica los cambios para guardar.|変更を適用して保存します。|请应用更改以保存。|Aplique para salvar as alterações.
aiAdvanced|고급 AI 설정|Advanced AI|IA avanzada|AI 詳細設定|高级 AI 设置|IA avançada
aiHints|모델, 오타 검수, 실행 로그|Models, spelling, logs|Modelos, ortografía y registros|モデル、誤字チェック、ログ|模型、拼写检查、运行日志|Modelos, revisão e registros
modelOpenAI|OpenAI 모델|OpenAI model|Modelo de OpenAI|OpenAI モデル|OpenAI 模型|Modelo da OpenAI
modelGemini|Gemini 모델|Gemini model|Modelo de Gemini|Gemini モデル|Gemini 模型|Modelo do Gemini
imgOpenAI|OpenAI 이미지 모델|OpenAI image model|Imag. de OpenAI|OpenAI 画像モデル|OpenAI 图像模型|Modelo de imagem da OpenAI
imgGemini|Gemini 이미지 모델|Gemini image model|Imag. de Gemini|Gemini 画像モデル|Gemini 图像模型|Modelo de imagem do Gemini
models|모델 적용|Models|Modelos|モデル|模型|Modelos
saveModel|모델 설정 적용|Apply models|Aplicar modelos|モデルを適用|应用模型|Aplicar modelos
noticeCopy|릴리즈 노트와 서비스 안내를 확인하세요. 변환 품질 설정은 플러그인에서 유지됩니다.|Release notes and service updates. Conversion settings stay in the plugin.|Notas de versión y avisos. Los ajustes de conversión se conservan en el plugin.|リリース情報とお知らせです。変換設定はプラグインに保持されます。|查看版本说明与服务公告。转换设置保留在插件内。|Novidades e avisos do serviço. As opções de conversão ficam no plugin.
editNotice|공지사항 편집|Edit notices|Editar avisos|お知らせを編集|编辑公告|Editar avisos
adminOnly|관리자 전용|Admin only|Solo admin|管理者のみ|仅限管理员|Só para admins
newNotice|새 공지|New|Nuevo|新規|新建|Novo
deleteNotice|삭제|Delete|Borrar|削除|删除|Excluir
fetchNotices|서버에서 불러오기|Load from server|Cargar del servidor|サーバーから取得|从服务器加载|Carregar do servidor
saveNotices|공지 저장|Save notices|Guardar avisos|お知らせを保存|保存公告|Salvar avisos
latest|최신 버전|Latest version|Última versión|最新のバージョン|最新版本|Última versão
minimum|최소 버전|Min. version|Versión mín.|最低バージョン|最低版本|Versão mín.
channel|채널|Channel|Canal|チャンネル|渠道|Canal
community|커뮤니티 URL|Community URL|URL comunidad|コミュニティ URL|社区链接|URL da comunidade
versionMessage|버전 안내|Version message|Mensaje de versión|バージョン情報|版本说明|Aviso da versão
published|게시일|Published|Fecha|公開日|发布日期|Publicado
noticeType|유형|Type|Tipo|種類|类型|Tipo
severity|중요도|Priority|Prioridad|重要度|重要性|Prioridade
noticeName|제목|Title|Título|タイトル|标题|Título
noticeBody|본문|Body|Contenido|本文|正文|Conteúdo
bullet|목록 · 한 줄에 하나씩|One bullet per line|Un punto por línea|1 行に 1 項目|每行一项|Um item por linha
noticeVisible|플러그인에 표시|Show in plugin|Mostrar en plugin|プラグインに表示|在插件中显示|Exibir no plugin
count|선택 수|Count|Cantidad|選択数|数量|Qtd.
kind|유형|Type|Tipo|種類|类型|Tipo
sizeLabel|크기|Size|Tamaño|サイズ|尺寸|Tamanho
varied|여러 크기|Multiple|Varios|複数|多种|Vários
mixedKind|혼합|Mixed|Mixto|混在|混合|Misto
notReady|내보낼 수 있는 프레임이나 레이어를 선택하세요.|Select an exportable frame or layer.|Elige un marco o capa exportable.|書き出せるフレームまたはレイヤーを選んでください。|请选择可导出的画框或图层。|Selecione um quadro ou uma camada exportável.
pickLayer|항목을 선택하세요|Select a layer|Elige una capa|レイヤーを選択|请选择图层|Selecione uma camada
tokens|사용 가능한 변수|File name tokens|Variables|使用できる変数|可用变量|Variáveis do nome
checking|파일을 확인하고 있어요…|Checking files…|Comprobando archivos…|ファイルを確認中…|正在检查文件…|Verificando arquivos…
invalidFile|파일 형식을 확인한 뒤 다시 선택하세요.|Check the file format and try again.|Comprueba el formato del archivo.|ファイル形式を確認してください。|请检查文件格式后重试。|Confira o formato e tente de novo.
unsupported|지원하지 않는 형식입니다.|Unsupported format.|Formato no compatible.|未対応の形式です。|不支持此格式。|Formato incompatível.
invalidPsd|올바른 PSD 파일을 선택하세요.|Choose a valid PSD file.|Elige un archivo PSD válido.|有効な PSD を選択してください。|请选择有效的 PSD 文件。|Escolha um PSD válido.
imported|캔버스에 가져왔습니다.|Imported to the canvas.|Importado al lienzo.|キャンバスに読み込みました。|已导入画布。|Importado para o canvas.
importing|가져오는 중…|Importing…|Importando…|読み込み中…|正在导入…|Importando…
processing|처리 중…|Working…|Procesando…|処理中…|正在处理…|Processando…
sourceReport|원본 검사 기록|Original report|Informe original|検査ログ|原始检查记录|Relatório original
fileReadyForImport|{n} 가져오기 준비됨|{n} ready to import|{n} listo para importar|{n} を読み込めます|可导入 {n}|{n} pronto para importar
sentToCanvas|캔버스로 보냈습니다.|Sent to the canvas.|Enviado al lienzo.|キャンバスに送信しました。|已发送至画布。|Enviado ao canvas.
badHeader|파일 내용이 확장자와 일치하지 않습니다.|The contents don’t match the file type.|El contenido no coincide con la extensión.|内容と拡張子が一致しません。|文件内容与扩展名不符。|O conteúdo não corresponde ao formato.
importDetails|파일 분석 보기|File details|Detalles del archivo|ファイルの詳細|文件详情|Detalhes do arquivo
importFailure|가져오지 못했어요. 자세한 내용을 확인하세요.|Import failed. Check details.|Error al importar. Ver detalles.|読み込みに失敗しました。詳細を確認してください。|导入失败，请查看详情。|Falha ao importar. Veja os detalhes.
selectMore|선택 항목|Selected items|Selección|選択項目|所选项目|Itens selecionados
readyZip|선택한 항목별로 PSD를 만들어 ZIP으로 저장해요.|Each item becomes a PSD in one ZIP.|Cada elemento se guarda como PSD en un ZIP.|各項目を PSD にして ZIP に保存します。|将各项分别保存为 PSD，并打包为 ZIP。|Um PSD por item, em um único ZIP.
kindFRAME|프레임|Frame|Marco|フレーム|画框|Quadro
kindTEXT|텍스트|Text|Texto|テキスト|文本|Texto
kindGROUP|그룹|Group|Grupo|グループ|组|Grupo
kindCOMPONENT|컴포넌트|Component|Componente|コンポーネント|组件|Componente
kindINSTANCE|인스턴스|Instance|Instancia|インスタンス|实例|Instância
kindRECTANGLE|사각형|Rectangle|Rectángulo|長方形|矩形|Retângulo
create|만들기|Create|Crear|作成|创建|Criar
import|가져오기|Import|Importar|読み込み|导入|Importar
edit|편집하기|Edit|Editar|編集|编辑|Editar
settings|설정|Settings|Ajustes|設定|设置|Ajustes
empty|변환할 항목을 선택하세요|Select a layer|Elige una capa|レイヤーを選択|请选择图层|Selecione uma camada
emptyHint|캔버스에서 프레임, 그룹, 텍스트 또는 이미지를 선택하세요.|Select a frame, group, text or image on the canvas.|Elige un marco, grupo, texto o imagen en el lienzo.|キャンバスでフレーム、グループ、テキストまたは画像を選択します。|在画布中选择画框、组、文本或图片。|Selecione um quadro, grupo, texto ou imagem no canvas.
selection|선택 개요|Selection|Selección|選択内容|所选内容|Seleção
itemCount|항목 {n}개|{n} items|{n} elementos|{n} 項目|{n} 项|{n} itens
frameCount|프레임 {n}개|{n} frames|{n} marcos|{n} フレーム|{n} 个画框|{n} quadros
textCount|텍스트 {n}개|{n} text layers|{n} textos|テキスト {n} 件|{n} 个文本|{n} textos
groupCount|그룹 {n}개|{n} groups|{n} grupos|{n} グループ|{n} 个组|{n} grupos
multi|선택 항목의 합계|Selection totals|Total de selección|選択項目の合計|所选内容合计|Totais da seleção
layers|레이어|Layers|Capas|レイヤー|图层|Camadas
editable|편집 가능 텍스트|Editable text|Texto editable|編集用テキスト|可编辑文本|Texto editável
groups|그룹|Groups|Grupos|グループ|组|Grupos
format|내보내기 형식|Export format|Formato|書き出し形式|导出格式|Formato de exportação
textEdit|편집 가능한 텍스트|Editable text|Texto editable|テキストを編集可能に|保留文本编辑功能|Texto editável
smart|스마트 오브젝트 유지|Keep Smart Objects|Objetos inteligentes|スマートオブジェクトを保持|保留智能对象|Manter objetos inteligentes
includeHidden|숨김 레이어 포함|Include hidden layers|Incluir capas ocultas|非表示レイヤーを含む|包含隐藏图层|Incluir camadas ocultas
advanced|고급 설정|Advanced|Avanzado|詳細設定|高级设置|Avançado
apply|적용|Apply|Aplicar|適用|应用|Aplicar
back|뒤로|Back|Volver|戻る|返回|Voltar
close|닫기|Close|Cerrar|閉じる|关闭|Fechar
stop|작업 중지|Stop|Detener|停止|停止|Parar
stopping|취소 중|Stopping…|Deteniendo…|停止中…|正在停止…|Parando…
makePsd|PSD 만들기|Create PSD|Crear PSD|PSD を作成|创建 PSD|Criar PSD
makeZip|ZIP 만들기|Create ZIP|Crear ZIP|ZIP を作成|创建 ZIP|Criar ZIP
used|PSD 사용량|PSD usage|Uso de PSD|PSD 利用量|PSD 用量|Uso de PSD
keep|레이어 구조 유지|Keep layers|Mantener capas|レイヤーを保持|保留图层结构|Manter camadas
keepHelp|텍스트와 그룹을 편집할 수 있어요.|Edit text and groups in Figma.|Edita texto y grupos en Figma.|テキストやグループを編集できます。|可在 Figma 中编辑文本和组。|Edite textos e grupos no Figma.
flat|단일 합성 이미지|Flatten to image|Una sola imagen|画像を統合|合并为单张图片|Achatar imagem
flatHelp|한 장의 이미지로 가져와요.|Import as one image.|Importa una sola imagen.|1 枚の画像として読み込みます。|导入为一张图片。|Importe como imagem única.
optLayer|레이어 처리|Layers|Capas|レイヤー処理|图层处理|Camadas
placement|배치 위치|Placement|Ubicación|配置先|放置位置|Posição
current|현재 페이지 중앙|Page center|Centro de página|ページの中央|当前页中心|Centro da página
newPage|새 페이지|New page|Nueva página|新規ページ|新页面|Nova página
selectFile|파일 선택|Choose file|Elegir archivo|ファイル選択|选择文件|Escolher arquivo
change|변경|Change|Cambiar|変更|更改|Trocar
fileTitle|파일 가져오기|Import file|Importar|ファイル読込|导入文件|Importar arquivo
files|파일 {n}개|{n} files|{n} archivos|{n} ファイル|{n} 个文件|{n} arquivos
toFigma|Figma로 가져오기|Import to Figma|Importar a Figma|Figma に読み込む|导入 Figma|Importar no Figma
stitch|이어 붙여 가져오기|Stack files|Apilar archivos|縦に並べて読み込む|依次拼接导入|Empilhar arquivos
mixed|한 번에 한 가지 형식만 선택하세요.|Choose one file type at a time.|Elige un solo tipo de archivo.|同じ形式のファイルを選択してください。|请一次选择一种文件格式。|Escolha um formato por vez.
checkCanvas|완료 후 캔버스에서 바로 확인할 수 있어요.|View the result on the canvas.|Verás el resultado en el lienzo.|完了後にキャンバスで確認できます。|完成后可在画布中查看。|Confira o resultado no canvas.
flatOnly|페이지별로 한 장의 이미지로 가져와요.|One image per page or slide.|Una imagen por página o diapositiva.|ページごとに画像として読み込みます。|每页或幻灯片导入为一张图片。|Uma imagem por página ou slide.
tools|모든 도구|All tools|Herramientas|すべてのツール|全部工具|Todas as ferramentas
quick|빠른 실행|Quick actions|Accesos rápidos|クイック操作|快捷操作|Ações rápidas
search|도구 검색|Search tools|Buscar herramientas|ツールを検索|搜索工具|Buscar ferramentas
found|검색 결과|Results|Resultados|検索結果|搜索结果|Resultados
nothing|일치하는 도구가 없어요|No tools found|No hay resultados|該当するツールがありません|未找到匹配工具|Nada encontrado
reset|검색어 지우기|Clear search|Borrar búsqueda|検索をクリア|清除搜索|Limpar busca
pin|빠른 실행에 고정|Pin to quick actions|Fijar en accesos rápidos|クイック操作に固定|固定到快捷操作|Fixar nas ações rápidas
unpin|고정 해제|Unpin|Desfijar|固定を解除|取消固定|Desafixar
appearance|화면 및 언어|Display & language|Pantalla e idioma|表示と言語|显示和语言|Aparência e idioma
system|시스템|System|Sistema|システム|系统|Sistema
light|라이트|Light|Claro|ライト|浅色|Claro
dark|다크|Dark|Oscuro|ダーク|深色|Escuro
lang|언어|Language|Idioma|言語|语言|Idioma
account|계정|Account|Cuenta|アカウント|账户|Conta
plan|플랜 상태|Plan status|Mi plan|プラン状況|套餐状态|Status do plano
api|API 연결|API settings|Conexión API|API 接続|API 连接|Ajustes da API
help|도움말|Help|Ayuda|ヘルプ|帮助|Ajuda
notices|공지사항|Updates|Novedades|お知らせ|公告|Novidades
support|지원 문의|Contact support|Soporte|お問い合わせ|联系支持|Falar com o suporte
memory|학습 메모리|Learning data|Aprendizaje|学習データ|学习记录|Aprendizado
privacy|개인정보 처리방침|Privacy|Privacidad|プライバシー|隐私政策|Privacidade
terms|이용약관|Terms|Condiciones|利用規約|服务条款|Termos
refund-policy|환불 정책|Refunds|Reembolsos|返金ポリシー|退款政策|Reembolsos
policies|약관 및 정책|Terms and policies|Condiciones y políticas|規約とポリシー|条款与政策|Termos e políticas
organize|레이어 정리|Layers|Capas|レイヤー整理|整理图层|Camadas
alignment|정렬 및 교정|Align & adjust|Alinear y ajustar|整列と補正|对齐和调整|Alinhar e ajustar
typography|텍스트|Text|Texto|テキスト|文本|Texto
imageEdit|이미지 보정|Images|Imágenes|画像補正|图像调整|Imagens
video|영상|Video|Vídeo|動画|视频|Vídeo
createImages|이미지 생성·확장|Image generation|Generar imágenes|画像生成・拡張|生成与扩展|Gerar imagens
share|공유·기타|Sharing|Compartir|共有・その他|分享与其他|Compartilhar
unlock|잠긴 레이어 해제|Unlock layers|Desbloquear capas|ロックを解除|解锁图层|Desbloquear camadas
detach|연결된 컴포넌트 해제|Detach instances|Desvincular instancias|インスタンスを解除|分离实例|Desvincular instâncias
autolayout|오토레이아웃 전체 해제|Remove auto layout|Quitar diseño automático|自動レイアウトを解除|移除自动布局|Remover layout automático
deleteHidden|숨겨진 레이어 삭제|Delete hidden layers|Borrar capas ocultas|非表示レイヤーを削除|删除隐藏图层|Excluir camadas ocultas
guide|프레임 가이드 전체 지우기|Clear frame guides|Borrar guías de marco|フレームのガイドを削除|清除画框参考线|Limpar guias do quadro
rename|레이어 이름 찾기/바꾸기|Rename layers|Renombrar capas|レイヤー名を置換|替换图层名称|Renomear camadas
comment|댓글 복사·붙여넣기|Copy & paste comments|Copiar/pegar comentarios|コメントをコピー・貼り付け|复制和粘贴评论|Copiar e colar comentários
split|긴 프레임 나누기|Split long frames|Dividir marcos largos|長いフレームを分割|拆分长画框|Dividir quadros longos
pixel|정수 픽셀 정렬 교정|Align to pixels|Alinear a píxeles|ピクセルに揃える|对齐像素|Alinhar aos pixels
buttonSize|버튼 사이즈 자동 맞춤|Fit button to text|Ajustar botón al texto|ボタンのサイズ調整|调整按钮尺寸|Ajustar botão ao texto
skew|기울기 보정|Adjust skew|Ajustar inclinación|傾きを補正|调整倾斜|Ajustar inclinação
radius|모서리 둥글기 조정|Corner radius|Redondear esquinas|角の丸みを調整|调整圆角|Raio dos cantos
borders|다중 테두리|Multiple strokes|Bordes múltiples|多重線|多重描边|Bordas múltiplas
responsiveTable|반응형 표|Responsive table|Tabla adaptable|レスポンシブ表|响应式表格|Tabela responsiva
graphicBusy|만드는 중…|Creating…|Creando…|作成中…|正在创建…|Criando…
graphicVerify|결과가 입력과 달라 취소했어요.|Result mismatch. Changes canceled.|El resultado no coincide. Se canceló la creación.|入力と一致しないため中止しました。|结果与输入不符，已取消。|O resultado não confere. Criação cancelada.
graphicError|레이어를 확인하고 다시 시도해 주세요.|Check the layer and try again.|Revisa la capa y vuelve a intentarlo.|レイヤーを確認して再試行してください。|请检查图层并重试。|Confira a camada e tente de novo.
graphicFont|Inter 글꼴을 불러올 수 없어요.|Could not load the Inter font.|No se pudo cargar la fuente Inter.|Inter フォントを読み込めません。|无法加载 Inter 字体。|Não foi possível carregar a fonte Inter.
graphicMade|레이어를 만들고 검증했어요.|Created and checked.|Creación verificada.|作成と確認が完了しました。|已创建并验证。|Criação verificada.
borderPick|편집 가능한 글자, 도형, 프레임을 하나 선택하세요.|Select one editable text layer, shape or frame.|Elige un texto, una forma o un marco editable.|編集可能なテキスト、図形、フレームを1つ選択。|请选择一个可编辑的文本、形状或画框。|Selecione um texto, forma ou quadro editável.
borderValue|색상과 두께를 확인하세요. 0.1–100px|Use a valid color and 0.1–100 px.|Usa un color válido y 0,1–100 px.|色と太さ（0.1〜100px）を確認してください。|请检查颜色和宽度（0.1–100px）。|Use uma cor válida e 0,1–100 px.
borderCreate|테두리 사본 만들기|Create outlined copy|Crear copia con bordes|縁取りしたコピーを作成|创建描边副本|Criar cópia com bordas
borderShow|원본 보기|Original|Original|元の表示|查看原图|Original
borderHide|테두리 보기|Show strokes|Ver bordes|線を表示|显示描边|Ver bordas
borderAdd|테두리 추가|Add stroke|Añadir borde|線を追加|添加描边|Adicionar borda
borderFill|채우기|Fill|Relleno|塗り|填充|Cor base
borderIn|안쪽|Inside|Interior|内側|内侧|Interna
borderOut|바깥쪽|Outside|Exterior|外側|外侧|Externa
borderColor|테두리 {n} 색상|Stroke {n} color|Color del borde {n}|線{n}の色|描边 {n} 颜色|Cor da borda {n}
borderWidth|테두리 {n} 두께 (px)|Stroke {n} width (px)|Grosor del borde {n} (px)|線{n}の太さ (px)|描边 {n} 宽度 (px)|Espessura da borda {n} (px)
borderSide|테두리 {n} 위치|Stroke {n} position|Posición del borde {n}|線{n}の位置|描边 {n} 位置|Posição da borda {n}
borderUp|테두리 {n} 위로|Move stroke {n} up|Subir borde {n}|線{n}を上へ|上移描边 {n}|Subir borda {n}
borderRemove|테두리 {n} 삭제|Remove stroke {n}|Quitar borde {n}|線{n}を削除|移除描边 {n}|Remover borda {n}
borderSample|예시|Sample|Ejemplo|サンプル|示例|Exemplo
tablePC|PC 표|Desktop|Escritorio|PC 表|桌面表格|Desktop
tableMO|모바일 카드|Mobile cards|Tarjetas|モバイルカード|移动卡片|Cartões
tableBoth|둘 다|Both|Ambos|両方|两者|Ambos
tableMake|표 만들기|Create table|Crear tabla|表を作成|创建表格|Criar tabela
tablePair|PC 표와 모바일 카드 만들기|Create table and cards|Crear tabla y tarjetas|表とカードを作成|创建表格和卡片|Criar tabela e cartões
tableCards|모바일 카드 만들기|Create mobile cards|Crear tarjetas|カードを作成|创建移动卡片|Criar cartões
tablePaste|첫 행은 열 제목 · 엑셀 또는 CSV|Paste a sheet or CSV with headers|Pega una tabla o CSV con títulos|見出し付きの表・CSV を貼り付け|粘贴含表头的表格或 CSV|Cole tabela ou CSV com cabeçalho
tableInvalid|첫 행은 제목, 아래는 1–50행. 2–8열로 맞춰 주세요.|Use a header and 1–50 rows with 2–8 columns each.|Usa títulos y 1–50 filas de 2–8 columnas.|見出しと1〜50行のデータを2〜8列で入力。|请填入表头和 1–50 行数据，每行 2–8 列。|Use cabeçalhos e 1–50 linhas com 2–8 colunas.
tableSize|PC는 열당 80px 이상, 모바일은 240–1200px로 설정하세요.|Allow 80 px per column on desktop and 240–1200 px on mobile.|Usa 80 px por columna en PC y 240–1200 px en móvil.|PC は1列80px以上、モバイルは240〜1200px。|桌面每列至少 80px，移动端宽度 240–1200px。|Use 80 px por coluna no PC e 240–1200 px no celular.
tableConflict|표 하나를 골라 다시 불러오세요.|Select one intact table and refresh.|Elige una tabla completa y actualiza.|表を1つ選び、再読み込みしてください。|请选择一个完整的表格并刷新。|Selecione uma tabela inteira e atualize.
tableAdd|행 추가|Add row|Añadir fila|行を追加|添加行|Adicionar linha
tableItem|새 항목|New item|Elemento|新規項目|新项目|Novo item
tableWidth|너비 (px)|Width (px)|Ancho (px)|幅 (px)|宽度 (px)|Largura (px)
tableRows|{n}행|{n} rows|{n} filas|{n}行|{n} 行|{n} linhas
tableCols|{n}열|{n} cols|{n} cols.|{n}列|{n} 列|{n} col.
tablePreview|미리보기|Preview|Vista previa|プレビュー|预览|Prévia
tableModel|모델|Model|Modelo|モデル|型号|Modelo
tableColor|색상|Color|Color|カラー|颜色|Cor
tableFeature|특징|Feature|Función|特長|特点|Destaque
tableBlue|블루|Blue|Azul|ブルー|蓝色|Azul
tableSand|샌드|Sand|Arena|サンド|沙色|Areia
tableTravel|휴대용 스피커|Portable speaker|Altavoz portátil|ポータブルスピーカー|便携式音箱|Caixa portátil
tableHome|두 대를 연결해 스테레오로 재생|Pair two speakers for stereo sound|Conecta dos para sonido estéreo|2台接続でステレオ再生|连接两台即可播放立体声|Conecte duas para som estéreo
colors|비슷한 색 묶기|Group similar colors|Agrupar colores|近い色をまとめる|合并相似颜色|Agrupar cores próximas
textStyle|텍스트 스타일 정리|Clean up text styles|Ordenar estilos de texto|テキストスタイルを整理|整理文本样式|Organizar estilos de texto
selectText|모든 텍스트 선택|Select all text|Seleccionar todo el texto|テキストをすべて選択|选择所有文本|Selecionar todo o texto
typo|오타 검수|Check spelling|Revisar ortografía|誤字をチェック|检查错字|Revisar ortografia
fix|오타 자동 수정|Fix typos|Corregir errores|誤字を修正|修正错字|Corrigir erros
translate|텍스트 번역|Translate text|Traducir texto|テキストを翻訳|翻译文本|Traduzir texto
ocr|이미지 텍스트 추출|Extract image text|Extraer texto|画像から文字を抽出|提取图片文字|Extrair texto de imagem
highlight|텍스트 하이라이트|Highlight text|Resaltar texto|テキストを強調|高亮文本|Realçar texto
lineHeight|텍스트 행간 조정|Adjust line height|Ajustar interlineado|行間を調整|调整行高|Ajustar entrelinhas
clearTypo|오타 주석 삭제|Clear typo notes|Borrar notas de ortografía|誤字の注釈を削除|删除错字标注|Limpar notas de revisão
crop|이미지 보이는 영역 맞춤|Fit visible image|Ajustar área visible|表示範囲に合わせる|适配可见区域|Ajustar à área visível
originalSize|원본 크기 맞춤|Restore image size|Restaurar tamaño|元のサイズに戻す|恢复原始大小|Restaurar tamanho
original|원본 이미지 저장|Save originals|Guardar originales|元画像を保存|保存原图|Salvar originais
webp|WebP 저장|Save WebP|Guardar WebP|WebP で保存|保存为 WebP|Salvar WebP
webpZip|ZIP 저장 · {n}개|Save ZIP · {n} files|Guardar ZIP · {n} archivos|ZIP 保存 · {n} 件|保存 ZIP · {n} 个文件|Salvar ZIP · {n} arquivos
webpPick|저장할 프레임이나 레이어를 선택하세요.|Select a frame or layer to save.|Selecciona un marco o una capa.|保存するフレームかレイヤーを選択してください。|请选择要保存的画框或图层。|Selecione um quadro ou uma camada.
webpPrev|이전 이미지|Previous image|Imagen anterior|前の画像|上一张|Imagem anterior
webpNext|다음 이미지|Next image|Imagen siguiente|次の画像|下一张|Próxima imagem
webpCompare|드래그해서 PNG와 WebP 비교|Drag to compare PNG and WebP|Arrastra para comparar PNG y WebP|ドラッグして PNG と WebP を比較|拖动对比 PNG 和 WebP|Arraste para comparar PNG e WebP
webpQuality|화질|Quality|Calidad|画質|画质|Qualidade
webpSize|크기|Size|Tamaño|サイズ|尺寸|Tamanho
webpWidth|너비|Width|Ancho|幅|宽度|Largura
webpTarget|장당 최대|Per file|Por archivo|1枚あたり|每张上限|Por arquivo
webpAuto|자동|Auto|Auto|自動|自动|Automática
webpNone|제한 없음|No limit|Sin límite|制限なし|不限|Sem limite
webpBusy|WebP 변환 중…|Encoding WebP…|Creando WebP…|WebP に変換中…|正在转换 WebP…|Convertendo WebP…
webpSent|다운로드를 요청했어요.|Download requested.|Descarga solicitada.|ダウンロードをリクエストしました。|已请求下载。|Download solicitado.
webpUnavailable|이미지를 만들 수 없어요. 선택을 확인하거나 크기를 줄여 보세요.|Cannot render. Check the selection or try a smaller size.|Revisa la selección o reduce el tamaño.|選択を確認するかサイズを小さくしてください。|请检查所选图层或减小尺寸。|Verifique a seleção ou reduza o tamanho.
webpUnsupported|이 환경은 WebP 저장을 지원하지 않아요.|WebP export is unavailable in this browser.|El navegador no permite exportar WebP.|この環境では WebP を保存できません。|当前环境不支持导出 WebP。|O navegador não permite exportar WebP.
webpTooLarge|이미지가 너무 커요. 배율이나 너비를 줄여 주세요.|Image too large. Reduce the scale or width.|Reduce la escala o el ancho de la imagen.|倍率または幅を小さくしてください。|图片太大，请减小缩放比例或宽度。|Reduza a escala ou a largura da imagem.
webpOver|목표 용량을 높이거나 크기를 줄여 주세요.|Raise the limit or reduce the image size.|Sube el límite o reduce el tamaño.|上限を増やすか画像を小さくしてください。|请提高大小上限或减小尺寸。|Aumente o limite ou reduza a imagem.
webpBatchError|ZIP을 만들 수 없어요. 선택 개수를 줄여 주세요.|Cannot create ZIP. Select fewer items.|No se pudo crear el ZIP. Selecciona menos elementos.|ZIP を作成できません。選択数を減らしてください。|无法创建 ZIP，请减少选择数量。|Não foi possível criar o ZIP. Selecione menos itens.
webpValue|너비와 용량을 양의 정수로 입력하세요.|Use whole numbers above zero for width and KB.|Usa enteros positivos para el ancho y los KB.|幅と容量は正の整数で入力してください。|宽度和大小请填写正整数。|Use números inteiros positivos para largura e KB.
webpRefresh|미리보기 새로고침|Refresh preview|Actualizar vista previa|プレビューを更新|刷新预览|Atualizar prévia
sharpen|선명도 보정|Sharpen|Enfocar|シャープ補正|锐化|Aumentar nitidez
tone|색감 자동 보정|Auto color|Color automático|色を自動補正|自动调色|Cor automática
palette|색상 추출|Extract colors|Extraer colores|色を抽出|提取颜色|Extrair cores
reference|참고 이미지 검색|Find references|Buscar referencias|参考画像を検索|查找参考图|Buscar referências
merge|이미지 합치기|Merge images|Combinar imágenes|画像を統合|合并图片|Mesclar imagens
gif|영상 GIF 변환|Video to GIF|Vídeo a GIF|動画を GIF に変換|视频转 GIF|Vídeo em GIF
apng|영상 APNG 변환|Video to APNG|Vídeo a APNG|動画を APNG に変換|视频转 APNG|Vídeo em APNG
render|GPT 2.0 재렌더링|GPT 2.0 rerender|Renderizar con GPT 2.0|GPT 2.0 再レンダリング|GPT 2.0 重新渲染|Renderizar com GPT 2.0
extend|이미지 영역 확장|Extend image|Ampliar imagen|画像を拡張|扩展图像|Expandir imagem
prototype|프로토타입 링크 복사|Copy prototype link|Copiar enlace del prototipo|プロトタイプのリンクをコピー|复制原型链接|Copiar link do protótipo
psdEngine|PSD 엔진|PSD engine|Motor PSD|PSD エンジン|PSD 引擎|Motor PSD
engine|최대 호환성|Max compatibility|Máxima compatibilidad|互換性を優先|最佳兼容性|Compatibilidade máxima
textMode|텍스트 처리|Text|Texto|テキスト処理|文本处理|Texto
editableMode|편집 가능|Editable|Editable|編集可能|可编辑|Editável
raster|비트맵|Bitmap|Mapa de bits|ビットマップ|位图|Bitmap
imageMode|이미지 처리|Images|Imágenes|画像処理|图片处理|Imagens
smartMode|스마트 오브젝트|Smart Objects|Obj. inteligentes|スマートオブジェクト|智能对象|Objetos inteligentes
hiddenMode|숨김 레이어|Hidden layers|Capas ocultas|非表示レイヤー|隐藏图层|Camadas ocultas
exclude|제외|Skip|Excluir|除外|排除|Ignorar
hiddenKeep|숨김 유지|Keep hidden|Mantener ocultas|非表示で保持|保持隐藏|Manter ocultas
fileRule|기본 이름 규칙|File name|Nombre del archivo|ファイル名|文件名|Nome do arquivo
default|기본값|Default|Predet.|標準|默认|Padrão
findReplace|레이어 이름 바꾸기|Rename layers|Renombrar capas|レイヤー名の変更|重命名图层|Renomear camadas
findHint|적용하기 전에 바뀔 이름을 확인하세요.|Preview the new names before applying.|Revisa los nombres antes de aplicar.|適用前に新しい名前を確認します。|应用前请预览新名称。|Confira os nomes antes de aplicar.
replace|찾기/바꾸기|Replace|Reemplazar|検索と置換|查找替换|Substituir
affix|앞/뒤 추가|Prefix / suffix|Prefijo / sufijo|前後に追加|前后添加|Prefixo / sufixo
findName|찾을 이름|Find|Buscar|検索|查找|Buscar
newName|바꿀 이름|Replace with|Reemplazar por|置換後|替换为|Substituir por
prefix|앞에 추가|Prefix|Prefijo|接頭辞|前缀|Prefixo
suffix|뒤에 추가|Suffix|Sufijo|接尾辞|后缀|Sufixo
case|대소문자 구분|Match case|Distinguir mayús.|大文字小文字を区別|区分大小写|Diferenciar maiúsculas
checkedOnly|체크한 항목만 적용|Checked only|Solo marcados|チェック済みのみ|仅勾选项|Só marcados
scope|범위|Scope|Alcance|範囲|范围|Escopo
login|로그인|Sign in|Iniciar sesión|ログイン|登录|Entrar
loginNeed|로그인이 필요해요|Sign in to continue|Inicia sesión|ログインが必要です|请先登录|Entre para continuar
loginHint|웹에서 PIGER에 로그인한 뒤 돌아오세요.|Sign in to PIGER on the web, then come back.|Inicia sesión en la web de PIGER y vuelve aquí.|ブラウザーで PIGER にログインし、ここに戻ります。|请在浏览器中登录 PIGER 后返回。|Entre no site do PIGER e volte aqui.
apiNeed|AI 연결이 필요해요|Connect to AI|Conectar con IA|AI 接続が必要です|需要连接 AI|Conectar à IA
apiHint|설정에서 OpenAI 또는 Gemini API 키를 입력한 후 적용하세요.|Add your OpenAI or Gemini key in Settings and apply it.|En Ajustes, añade la clave de OpenAI o Gemini y aplica los cambios.|設定で OpenAI または Gemini のキーを入力して適用します。|在设置中输入 OpenAI 或 Gemini 密钥并应用。|Em Ajustes, informe a chave da OpenAI ou do Gemini e aplique.
apiAction|API 키 설정|Set API key|Clave API|API キー設定|设置 API 密钥|Configurar chave
later|나중에|Later|Luego|後で|稍后|Depois
splitTitle|긴 프레임 나누기|Split a long frame|Dividir marco|長いフレームを分割|分割长画框|Dividir quadro longo
splitHint|원본은 그대로 유지됩니다. 나누는 방법을 선택하세요.|Choose how to split it. The original stays intact.|Elige el método. El original se conserva.|元のフレームを残したまま分割します。|请选择分割方式。原画框将保留。|Escolha como dividir. O original será mantido.
splitAuto|자동 나누기|Automatic|Automático|自動分割|自动分割|Automático
splitManual|그룹 기준 나누기|By group|Por grupo|グループ単位|按组分割|Por grupo
splitAutoHint|레이어 구조와 길이를 기준으로 나눠요.|Use the layer structure and length.|Usa la estructura y la altura de las capas.|レイヤーの構造と長さで分割します。|按图层结构和长度分割。|Usa a estrutura e a altura das camadas.
splitManualHint|내부 그룹과 프레임을 기준으로 나눠요.|Use the groups and frames inside.|Usa los grupos y marcos internos.|内側のグループとフレームで分割します。|按内部组和画框分割。|Usa grupos e quadros internos.
cancel|취소|Cancel|Cancelar|キャンセル|取消|Cancelar
applyNow|적용|Apply|Aplicar|適用|应用|Aplicar
resetValue|초기화|Reset|Restablecer|リセット|重置|Redefinir
typoTitle|오타 검수 방식|Check spelling|Revisar ortografía|誤字チェック|拼写检查|Revisar ortografia
typoHint|문구를 수정하지 않고 후보만 표시해요.|Flag possible typos without editing text.|Marca posibles errores sin editar el texto.|候補だけを表示し、テキストは変更しません。|仅标记可能的错误，不修改文本。|Sinaliza possíveis erros sem alterar o texto.
fast|빠른 검수|Quick|Rápida|簡易|快速|Rápida
fastHint|로컬 규칙|Local rules|Reglas locales|ローカル規則|本地规则|Regras locais
detail|정밀 검수|Detailed|Detallada|詳細|详细|Detalhada
detailHint|AI 검수|AI check|Usar IA|AI で確認|AI 检查|Revisão com IA
translateTitle|번역 언어 선택|Translate to|Traducir a|翻訳先の言語|选择目标语言|Traduzir para
translateHint|선택한 레이어의 텍스트가 바뀝니다.|This replaces text in the selected layers.|Se reemplazará el texto de las capas elegidas.|選択したレイヤーのテキストを置き換えます。|将替换所选图层的文本。|O texto das camadas selecionadas será substituído.
highlightTitle|텍스트 하이라이트|Highlight text|Resaltar texto|テキストを強調|文本高亮|Realçar texto
highlightHint|선택한 텍스트의 배경과 글자색을 조정하세요.|Set the highlight and text colors.|Ajusta el resaltado y el color del texto.|背景色と文字色を調整します。|调整高亮与文字颜色。|Escolha as cores do realce e do texto.
highlightPreview|미리보기|Preview|Vista previa|プレビュー|预览|Prévia
sharpTitle|선명도 보정|Sharpen|Enfocar|シャープ補正|锐化|Nitidez
sharpHint|보정 방식과 강도를 선택하세요.|Choose a method and strength.|Elige el método y la intensidad.|方法と強さを選びます。|选择方式和强度。|Escolha o método e a intensidade.
edge|윤곽 선명화|Edges|Bordes|輪郭|边缘|Bordas
edgeHint|큰 윤곽을 또렷하게 보정해요.|Enhance broad outlines.|Refuerza los contornos grandes.|大きな輪郭を強調します。|增强整体轮廓。|Realça os contornos principais.
texture|질감 선명화|Texture|Textura|質感|纹理|Textura
textureHint|작은 디테일을 선명하게 보정해요.|Bring out fine details.|Resalta los detalles finos.|細部を鮮明にします。|突出细节。|Realça os detalhes finos.
level|강도|Strength|Intensidad|強さ|强度|Intensidade
low|약|Low|Baja|弱|低|Baixa
medium|중|Medium|Media|中|中|Média
high|강|High|Alta|強|高|Alta
toneTitle|색감 자동 보정|Auto color|Color automático|色を自動補正|自动调色|Cor automática
toneNatural|자연 보정|Natural|Natural|自然|自然|Natural
toneWhite|화이트 밸런스|White balance|Balance de blancos|白色補正|白平衡|Balanço de branco
toneBright|밝기 균형|Brightness|Brillo|明るさ|亮度|Brilho
toneContrast|대비 강조|Contrast|Contraste|コントラスト|对比度|Contraste
toneVivid|색감 살리기|Vibrance|Intensidad|鮮やかさ|自然饱和度|Vibração
skewTitle|기울기 보정|Skew & rotate|Inclinar y girar|傾き補正|倾斜与旋转|Inclinar e girar
skewH|수평|Horizontal|Horizontal|水平|水平|Horizontal
skewV|수직|Vertical|Vertical|垂直|垂直|Vertical
skewR|회전|Rotation|Rotación|回転|旋转|Rotação
online|최신 버전|Up to date|Al día|最新版|已是最新版本|Atualizado
refresh|새로고침|Refresh|Actualizar|更新|刷新|Atualizar
signOut|로그아웃|Sign out|Salir|ログアウト|退出登录|Sair
payment|결제 페이지 열기|Billing|Facturación|お支払い|账单|Cobrança
logGoogle|Google 로그인|Sign in with Google|Acceder con Google|Google でログイン|使用 Google 登录|Entrar com o Google
longTitle|긴 PSD 나누기|Split a long PSD|Dividir PSD|長い PSD を分割|分割长 PSD|Dividir PSD longo
originalTitle|원본 이미지 저장|Save originals|Guardar originales|元画像を保存|保存原图|Salvar originais
longHint|메모리 오류를 막기 위해 PSD용 임시 구간으로 나눠 생성합니다.|Use temporary sections to avoid running out of memory.|Se usarán secciones temporales para evitar errores de memoria.|メモリ不足を防ぐため一時的に分割します。|临时分段处理，避免内存不足。|Use seções temporárias para evitar falta de memória.
longNote|복제한 구간에서만 작업해 원본은 그대로 유지돼요.|Only copies are processed. The original stays intact.|Solo se procesan copias. Se conserva el original.|複製した区間だけを処理し、元のデータを保持します。|仅处理副本，保留原稿。|Só as cópias serão processadas. O original será mantido.
longGo|PSD 나누기|Split PSD|Dividir PSD|PSD を分割|分割 PSD|Dividir PSD
target|대상|Target|Destino|対象|目标|Destino
size|원본 크기|Size|Tamaño|元のサイズ|原始尺寸|Tamanho
sections|생성 구간|Sections|Secciones|分割数|分段数|Seções
height|구간 높이|Height|Altura|区間の高さ|分段高度|Altura
maximum|최대 기준|Limit|Límite|上限|上限|Limite
nodes|노드|Nodes|Nodos|ノード|节点|Nós
texts|텍스트|Text|Texto|テキスト|文本|Texto
images|이미지|Images|Imágenes|画像|图片|Imagens
miniFavorite|즐겨찾기|Favorites|Favoritos|お気に入り|收藏夹|Favoritos
miniType|이름이나 키워드로 검색|Search by name or keyword|Buscar por nombre o tema|名前・キーワードで検索|按名称或关键词搜索|Buscar por nome ou palavra
miniGroups|카테고리|Categories|Categorías|カテゴリー|分类|Categorias
miniDone|작업 결과|Result|Resultado|実行結果|处理结果|Resultado
miniEmpty|즐겨찾기가 비어 있어요|No favorites yet|Aún no hay favoritos|お気に入りはまだありません|暂无收藏|Sem favoritos
miniPinTip|도구 옆 핀을 눌러 추가하세요.|Tap the pin next to a tool to save it.|Pulsa el pin para guardar.|ツールの横のピンで追加できます。|点击工具旁的图钉即可收藏。|Clique no alfinete da ferramenta para fixar.
miniNoQuery|일치하는 도구가 없어요|No tools found|Sin resultados|該当するツールがありません|未找到匹配的工具|Nada encontrado
miniClear|검색 지우기|Clear search|Borrar búsqueda|検索をクリア|清除搜索|Limpar busca
miniTryAgain|다른 검색어를 선택해 보세요.|Try a different keyword.|Prueba con otro término.|別のキーワードで検索してください。|请尝试其他关键词。|Tente outro termo.
miniEdit|편집 도구|Edit tools|Editar|編集ツール|编辑工具|Ferramentas de edição
miniTools|모든 도구|All tools|Todas las herramientas|すべてのツール|全部工具|Todas as ferramentas
miniTerm0|레이어|Layers|Capas|レイヤー|图层|Camadas
miniTerm1|텍스트|Text|Texto|テキスト|文本|Texto
miniTerm2|이미지|Images|Imagen|画像|图片|Imagens
miniTerm3|영상|Video|Vídeo|動画|视频|Vídeo
miniTerm4|정렬|Align|Alinear|整列|对齐|Alinhar
miniTerm5|댓글|Comments|Comentarios|コメント|评论|Comentários
miniTerm6|오타|Typos|Errores|誤字|错字|Erros
miniTerm7|색상|Color|Color|色|颜色|Cor
miniPreview|고객 모드로 보기|Preview customer mode|Ver como cliente|顧客モードで表示|预览客户模式|Ver como cliente
miniSynced|계정에 저장됨|Saved to account|Guardado en la cuenta|アカウントに保存済み|已保存至账号|Salvo na conta
miniReturn|관리자 모드로 돌아가기|Return to admin|Volver a admin|管理者モードへ戻る|返回管理员模式|Voltar ao modo admin
miniSelect|프레임을 선택하세요|Select a frame|Elige un marco|フレームを選択|请选择画框|Selecione um quadro
miniSelectHint|캔버스에서 고른 항목을 PSD로 만들어요.|Export a canvas selection to PSD.|Exporta la selección a PSD.|選択した項目を PSD に変換します。|将画布中的所选项目导出为 PSD。|Exporte a seleção do canvas em PSD.
miniExpand|미리보기 확대|Expand preview|Ampliar vista|プレビューを拡大|展开预览|Ampliar prévia
miniShrink|미리보기 접기|Collapse preview|Reducir vista|プレビューを閉じる|收起预览|Recolher prévia
miniExport|내보내기 옵션|Export options|Opciones de exportación|書き出し設定|导出选项|Opções de exportação
miniFormat|저장 형식|File format|Formato|保存形式|文件格式|Formato do arquivo
miniLayers|레이어 옵션|Layer options|Opciones de capas|レイヤー設定|图层选项|Opções de camada
miniSummary|선택 정보|Selection info|Selección|選択情報|所选内容|Resumo da seleção
miniTotal|전체 레이어|Layers|Capas|レイヤー数|图层总数|Camadas
miniText|텍스트 레이어|Text layers|Capas de texto|テキストレイヤー|文本图层|Camadas de texto
miniHidden|숨김 레이어|Hidden layers|Capas ocultas|非表示レイヤー|隐藏图层|Camadas ocultas
miniHiddenCount|숨김 레이어 {n}개 포함|Hidden layers included · {n}|Capas ocultas incluidas · {n}|非表示レイヤー {n} 件を含む|含 {n} 个隐藏图层|Ocultas incluídas · {n}
miniIncludes|숨김 레이어 포함|Hidden layers included|Incluye capas ocultas|非表示レイヤーを含む|包含隐藏图层|Inclui camadas ocultas
miniRaster|텍스트 이미지화|Rasterized text|Texto rasterizado|テキストを画像化|文本已栅格化|Texto rasterizado
miniCount|{n}개|{n}|{n}|{n} 件|{n} 个|{n}
miniOK|확인|Done|Aceptar|完了|完成|Pronto
miniAgain|다시 선택할 프레임|Select again|Volver a elegir|再選択フレーム|重新选择画框|Selecionar de novo
miniBack|캔버스로 돌아가기|Back to canvas|Volver al lienzo|キャンバスに戻る|返回画布|Voltar ao canvas
miniReady|{n} 준비 완료|{n} ready|{n} listo|{n} の準備完了|{n} 已就绪|{n} pronto
miniSave|다시 저장|Save again|Guardar de nuevo|再度保存|再次保存|Salvar de novo
miniSavedFail|일부 프레임에 재실행을 저장하지 못했어요.|Some frames could not save relaunch options.|No se guardaron todos los accesos.|一部のフレームに設定を保存できません。|部分画框无法保存重新运行选项。|Não foi possível salvar as opções em alguns quadros.
miniRepeat|PSD 다시 만들기|Recreate PSD|Volver a crear PSD|PSD を再作成|重新创建 PSD|Recriar PSD
miniRepeatZip|ZIP 다시 만들기|Recreate ZIP|Volver a crear ZIP|ZIP を再作成|重新创建 ZIP|Recriar ZIP
miniSelected|선택한 프레임|Selection|Selección|選択中のフレーム|所选画框|Seleção
miniQuickText|텍스트 레이어 선택|Select text layers|Elegir capas de texto|テキストを選択|选择文本图层|Selecionar textos
miniCheckHidden|숨김 레이어 확인|Review hidden layers|Revisar capas ocultas|非表示を確認|查看隐藏图层|Ver camadas ocultas
miniSearchHint|키워드를 고르거나 직접 입력하세요|Choose a term or type to search|Elige o escribe una palabra|候補を選ぶか入力して検索|点选关键词或输入搜索|Escolha um termo ou digite para buscar
miniPin|즐겨찾기 추가|Add to favorites|Añadir a favoritos|お気に入りに追加|加入收藏|Adicionar aos favoritos
miniUnpin|즐겨찾기 해제|Remove from favorites|Quitar de favoritos|お気に入りから削除|取消收藏|Remover dos favoritos
miniLocked|Pro 플랜에서 사용할 수 있어요.|Available with a Pro plan.|Disponible con el plan Pro.|Pro プランでご利用いただけます。|需要专业版套餐。|Disponível no plano Pro.
miniUnavailable|현재 사용할 수 없어요.|Currently unavailable.|No disponible ahora.|現在利用できません。|暂时无法使用。|Indisponível no momento.
miniGuard|선택한 항목에 적용할까요?|Apply to the selection?|¿Aplicar a la selección?|選択項目に適用しますか？|应用于所选项目？|Aplicar à seleção?
miniGuardHint|선택한 레이어와 하위 항목이 변경됩니다.|This changes selected layers and their contents.|Cambiarán las capas y su contenido.|選択したレイヤーと内容が変わります。|所选图层及其内容将被修改。|Isso altera as camadas selecionadas e o conteúdo delas.
miniTheme|화면 테마|Theme|Tema|テーマ|界面主题|Tema
miniThemeChoose|테마 선택|Choose a theme|Elegir tema|テーマを選択|选择主题|Escolha um tema
miniPrefs|환경 설정|Preferences|Preferencias|環境設定|偏好设置|Preferências
miniAccount|내 계정|My account|Mi cuenta|アカウント|我的账户|Minha conta
miniAccountMore|계정 및 도움말|Account & help|Cuenta y ayuda|アカウントとヘルプ|账户和帮助|Conta e ajuda
miniImportOptions|가져오기 옵션|Import options|Opciones de importación|読み込み設定|导入选项|Opções de importação
miniPlace|배치 방식|Import as|Importar como|配置方法|放置方式|Importar como
miniChoose|가져올 파일 선택|Choose a file|Elegir archivo|ファイルを選択|选择文件|Escolher arquivo
miniDrop|파일을 여기에 놓거나 직접 선택하세요.|Drop a file here or choose a file.|Suelta o elige un archivo.|ファイルをドロップまたは選択。|拖放或选择文件。|Solte um arquivo aqui ou escolha um arquivo.
miniAdvanced|세부 설정|Details|Detalles|詳細設定|详细设置|Detalhes
miniHelp|도움말|Help|Ayuda|ヘルプ|帮助|Ajuda
miniReview|변환 내역|Export details|Ver detalles|書き出しの詳細|导出详情|Detalhes da exportação
miniCancel|취소|Cancel|Cancelar|キャンセル|取消|Cancelar
miniBusy|처리 중|Working…|Procesando…|処理中|处理中|Processando…
miniChanged|선택이 변경됐어요. 다시 확인해 주세요.|Selection changed. Check it again.|La selección cambió. Revísala.|選択が変わりました。再確認してください。|所选内容已更改，请重新确认。|A seleção mudou. Confira de novo.
miniBasic|Basic 이상에서 사용할 수 있어요.|Available with Basic or higher.|Disponible con Basic o superior.|Basic 以上で利用できます。|需要 Basic 或更高套餐。|Disponível no Basic e no Pro.
effects|효과|Effects|Efectos|効果|效果|Efeitos`;
const pbCopy = new Map(
  pbLines.split("\n").map((row) => {
    const [key, ...labels] = row.split("|");
    return [key, labels];
  }),
);
let localeIndex = 0;
function copy(key, n) {
  const choices = pbCopy.get(key);
  const label = choices && (choices[localeIndex] || choices[1]);
  return label ? label.replace("{n}", String(n)) : key;
}
const editGroups = [
  ["organize", "LayerGroup"],
  ["alignment", "AlignStartVertical"],
  ["typography", "Type"],
  ["imageEdit", "PictureGroup"],
  ["video", "Clapperboard"],
  ["createImages", "WandSparkles"],
  ["share", "Link2"],
];
// This map only decorates native commands. It never grants visibility or access.
const editNames = {
  aiUnlockLockedLayersButton: ["unlock", "LockOpen", 0],
  aiDetachLinkedComponentsButton: ["detach", "Component", 0],
  aiAutoLayoutOffButton: ["autolayout", "LayoutList", 0],
  aiDeleteHiddenLayersButton: ["deleteHidden", "Trash2", 0],
  aiClearFrameGuidesButton: ["guide", "Ruler", 0],
  aiFindReplaceLayerNamesButton: ["rename", "Replace", 0],
  aiCopyFrameCommentsButton: ["comment", "MessagesSquare", 0],
  aiSplitLongFrameButton: ["split", "UnfoldVertical", 0],
  aiPixelPerfectButton: ["pixel", "Grid2X2", 1],
  aiButtonTextAutoSizeButton: ["buttonSize", "AlignHorizontalSpaceAround", 1],
  aiSkewTransformButton: ["skew", "MoveDiagonal", 1],
  aiCornerRadiusButton: ["radius", "Radius", 1],
  aiMultiBorderButton: ["borders", "MultiBorder", 1],
  aiResponsiveTableButton: ["responsiveTable", "ResponsiveTable", 1],
  aiGroupSimilarColorsButton: ["colors", "SwatchBook", 1],
  aiTextStyleNormalizeButton: ["textStyle", "CaseSensitive", 1],
  aiSelectAllTextButton: ["selectText", "TextSelect", 2],
  aiTypoAuditButton: ["typo", "SpellCheck", 2],
  aiTypoFixButton: ["fix", "SpellCheck2", 2],
  aiTranslateButton: ["translate", "Languages", 2],
  aiImageTextFeasibilityButton: ["ocr", "ScanText", 2],
  aiTextHighlightButton: ["highlight", "Highlighter", 2],
  aiTextLineHeightButton: ["lineHeight", "ArrowDownUp", 2],
  aiTypoClearButton: ["clearTypo", "MessageSquareOff", 2],
  aiImageBoundsFitButton: ["crop", "Crop", 3],
  aiImageOriginalSizeFitButton: ["originalSize", "Maximize", 3],
  aiOriginalImageDownloadButton: ["original", "Download", 3],
  aiWebpExportButton: ["webp", "FileImage", 3],
  aiImageSharpenButton: ["sharpen", "Aperture", 3],
  aiImageAutoToneButton: ["tone", "SunMedium", 3],
  aiColorExtractButton: ["palette", "Pipette", 3],
  aiImageReferenceSearchButton: ["reference", "ImagePlus", 3],
  aiImageMergeButton: ["merge", "Combine", 3],
  aiVideoToGifButton: ["gif", "Film", 4],
  aiVideoToApngButton: ["apng", "Clapperboard", 4],
  aiImageGptRerenderButton: ["render", "WandSparkles", 5],
  aiImageExtendButton: ["extend", "Expand", 5],
  aiCopyPrototypeLinkButton: ["prototype", "Link2", 6],
};
