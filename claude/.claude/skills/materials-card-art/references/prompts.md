# 이미지 생성 프롬프트

나중에 최종 그림 후보(래스터)를 이미지 생성 도구로 만들 때 쓴다. 이미지 모델은 영어 문장에 더 안정적으로 반응하므로 프롬프트는 영어로 쓰고, 카드 이름은 한국어로 함께 적어 둔다.

## 가장 좋은 방법: 지금 SVG를 기준 그림으로 쓴다
글만으로는 구도와 색이 매번 달라진다. **같은 카드의 SVG를 PNG로 바꿔 '스타일·구도 참조 이미지'로 함께 넣으면**(이미지 투 이미지, 스타일 참조, 구도 고정 기능 등) 덱 전체가 한 벌로 유지된다. 프롬프트는 그 위에 질감과 디테일을 더하는 역할이다.
- 참조 이미지: 저장소의 `claude/assets/cards/<카드ID>.svg`를 768x1024 PNG로 렌더링한 것, 또는 이 스킬의 `assets/glass-reference.jpg`(덱 전체)
- 참조 강도는 구도가 유지될 만큼 높게, 디테일이 새로 생길 만큼 낮게

## 공통 규격 (모든 프롬프트에 붙인다)
```
portrait 3:4 card illustration, 768x1024, single centered subject with its key features in the middle half of the image, generous margin to the frame, no text, no letters, no numbers, no watermark, no signature, no card border or UI
```
부정 프롬프트(지원하는 도구에서):
```
text, letters, numbers, watermark, signature, logo, UI, card frame text, photorealistic, 3d render, cgi, blurry, noisy, gradient shading inside glass pieces, extra limbs, cropped subject, busy cluttered background
```

## 유리 세력 (확정 화풍)
```
A stained glass window panel set in a pointed gothic arch with a dark stone surround. Thick dark lead lines (came) separate flat pieces of colored glass. The background is made of irregular triangular shards in {BACKGROUND} tones, lit from behind so the center glows softly with a faint warm halo. The subject is {SUBJECT}, built from large, simple, flat glass pieces in {SUBJECT_COLORS} with a gold accent. Faces are a plain skin-colored disc with only two or three thin painted lines for the eyes and mouth (grisaille). Luminous, calm, elegant, readable at small size. {COMMON}
```
- `{BACKGROUND}`: deep navy and indigo / violet and purple / teal and dark cyan / bright cobalt dawn blue / warm amber and honey
- 프리즘·굴절 카드만: `a fan of six rainbow-colored glass rays (red, orange, yellow, green, blue, violet)`를 주제에 덧붙인다.

### 카드별 주제 ({SUBJECT} / {BACKGROUND})

| 카드 | SUBJECT | BACKGROUND |
|---|---|---|
| 유리 나비 glass_butterfly | a symmetrical butterfly with faceted wings of pale cyan, lavender, teal and pale gold, white and gold wing spots, slender dark violet body and curled antennae | violet and purple |
| 렌즈 궁수 lens_archer | an elf archer in green seen from the side, drawing a golden bow; the arrow is a white beam of light passing through a round glass lens | teal and dark cyan |
| 거울 방패병 mirror_shieldbearer | a helmeted soldier with a red plume holding a large round mirror shield of silver-blue wedges with a glowing center, a tall spear at the side | deep navy and indigo |
| 스테인드글라스 성기사 glass_paladin | a paladin in silver and white with a red heraldic cross on the chest, a blue kite shield with a gold cross, a raised white sword, a gold halo behind the head | bright cobalt dawn blue |
| 프리즘 사제 prism_priest | a robed priest in white and gold with a violet hood, both arms raised holding a glass prism above the head that splits light into rainbow rays | bright cobalt dawn blue |
| 샹들리에 수호자 chandelier_warden | an armored guardian with a tall blue tower shield marked by a gold cross, standing under a great golden chandelier with candles and hanging crystal drops casting a cone of light | violet and purple |
| 유리탑 거인 glass_tower_giant | a giant whose body is a glass skyscraper curtain wall of blue panes, a spire for a head with a glowing gold window eye, blocky arms, a thin bright crack running down one side | deep navy night with small stars and dark city silhouettes |
| 프리즘 드래곤 prism_dragon | a dragon made of faceted pale cyan, lavender and white glass with wide angular wings and gold horns, a beam of white light entering its chest and leaving as a rainbow fan | deep navy and indigo |
| 온실 greenhouse | an arched glass greenhouse with a grid of panes, green plants and a small palm visible through the glass, a cyan door, a sun with soft rays | bright cobalt dawn blue |
| 전망대 observatory | a slender stone tower with a faceted cyan glass dome and a golden telescope pointing at the sky, a pale moon | deep navy night with small stars |
| 대성당 창 cathedral_window | a large rose window filling the panel: an outer ring of alternating ruby and cobalt petals, inner petals of gold, cyan, lavender and green, a gold center with a small red cross | violet and purple |
| 유리 대성당 glass_cathedral | the facade of a cathedral made entirely of colored glass: a central gabled nave with a gold spire, a small rose window, two side towers with pointed windows, rays of dawn light behind | bright cobalt dawn blue |
| 굴절 refraction | a large clear glass prism; a white beam enters from the left, bends inside, and leaves as a fan of rainbow rays to the right | deep navy and indigo |
| 반사 reflection | a tall silver mirror pane with a gold frame; a red beam strikes it with a bright star of impact and bounces back as white light | violet and purple |
| 투명 transparency | the ghostly outline of a knight with sword and shield made of nearly clear glass, the colorful background visible through it, two small glowing cyan eyes | bright cobalt blue mixed with violet and teal |
| 눈부심 glare | a blinding white sun with long gold and cream rays filling the panel, the dark silhouette of a hand raised to shield the eyes in the lower corner | warm amber and honey |
| 균열 메우기 crack_mending | a shield-shaped pane of pale blue glass broken into four shards, the cracks joined with glowing gold seams | deep navy and indigo |
| 연마 polishing | a spinning grey grinding wheel with motion arcs and a faceted cyan and lavender gem held against it, sparks of gold and white | teal and dark cyan |
| 강화유리 tempered_glass | a framed pane of pale tempered glass with a faint iridescent stress pattern, a steel hammer bouncing off it with a bright star of impact | deep navy and indigo |
| 착색 staining | a pane half clear and half filled with bold colored shards (ruby, gold, cobalt, green, violet, orange), a paintbrush with a red tip touching it, colored drops, a row of small colored shards below | bright cobalt dawn blue |

## 플라스틱 세력 (확정 화풍: 조립식 프라모델)
```
A plastic model kit still on its sprue, photographed flat from above on a near-black cutting mat. A thick rounded plastic runner frame runs around the edge with a small blank tag at the top; inside, a few thin runner bars branch irregularly like a real injection-molded sprue. The subject, {SUBJECT}, is shown assembled but made of separate molded parts with small gaps between them, each outer part attached to the nearest runner by a tiny gate with a nub. Everything is molded in one satin, non-glossy {KIT_COLOR} plastic, with only a very gentle top-left light; panel lines are engraved as thin dark grooves. {ACCENT} Calm, technical, graphic, readable at small size, no text, no part numbers. {COMMON}
```
- `{KIT_COLOR}`: 효과 계열의 사출 색 — muted brick red / ochre amber / dusty pink / olive lime green / muted violet / steel blue
- `{ACCENT}`: 빛나던 부분은 `a few chrome-silver parts for ...`, 투명한 부분은 `clear transparent plastic parts for ...`로 적는다. 없으면 지운다.
- 카드별 주제는 `references/plastic.md`의 분류별 주제와 생성기 함수의 설명 문장을 영어로 옮겨 쓴다.

## 실리콘 세력 (확정 화풍: 회로 칩)
```
A single semiconductor chip seen from above, filling the frame: a matte black chip package with small metal pins along both sides and a gold-sealed die window with chamfered corners. Inside the window is a dark {SUBSTRATE} circuit substrate with faint thin traces that run only horizontally, vertically and at 45 degrees, small memory grids and vias, darker around the edges. The subject, {SUBJECT}, is built from flat dark slate-blue silicon plates outlined by a glowing cyan signal line with a soft bloom, octilinear shapes only, with a few gold traces and glowing cyan or green indicator lights. A faint iridescent wafer sheen over everything. The frame and the background are quiet; the glowing subject is the brightest thing. {COMMON}
```
- `{SUBSTRATE}` = 효과 계열: 엿보기·공개 `green printed-circuit-board` / 복제 `deep purple silicon die` / 연산·순서 `dark bronze wafer` / 무효·위장 `midnight navy die` / 강화·초기화 `dark smoldering crimson die`
- 상대·해킹 요소는 `hot magenta signal`, 예측·복제 중인 것은 `a dashed glowing cyan outline, not yet solid`로 따로 적는다.
- 카드별 주제는 `references/silicon.md`의 분류별 주제와 생성기 함수의 설명 문장을 영어로 옮겨 쓴다.

## 강철 세력 (확정 화풍: 리벳 강판)
```
A flat mosaic made entirely of riveted rectangular steel plates, like the hull of a ship, seen straight on through a steel portal frame (two riveted I-beam columns, a top beam and triangular gusset plates in the upper corners). The whole picture is built from 3:2 plates laid in a staggered brick bond; large plates cover the background, and the plates split into smaller and smaller rectangles only along the subject's outline, so the subject reads as a slightly abstract, stepped silhouette assembled from plates. Thin dark seams between plates, small pale rivets in the corners of the large plates. The background plates are a quiet dark {FINISH}. The subject, {SUBJECT}, is made of plates in three steel greys (light, mid, dark) that separate its parts; only {ACCENT} shows the heat-tint temper colors of steel (straw, bronze, purple, blue). No shading, no gloss, no perspective depth; flat, constructed, graphic, readable at small size. {COMMON}
```
- `{FINISH}`: 계열에 따라 bronze (쌓기) / galvanized grey-teal (옮기기) / rust brown (돌격) / blued steel navy (방어) / red-oxide primer maroon (공격)
- `{ACCENT}`: 그 카드의 담금질 색 한두 곳. 예: `the spear tip` / `the chest diamond` / `the blade` / `the molten metal (straw and bronze only)`
- 카드별 주제는 `references/steel.md`의 분류별 주제와 생성기 함수의 설명 문장을 영어로 옮겨 쓴다. 인물은 heroic proportions, small head, long legs, never a boxy robot.

## 중립 지형 (확정 화풍: 새벽의 선판화)
```
A quiet landscape at early dawn rendered as a line engraving: the whole picture is built from evenly spaced thin horizontal lines on a dark ground, and each line gets thicker where the scene is brighter, like banknote or copperplate engraving. The sky fades from muted blue-violet at the top through dusty rose to a warm peach glow at the horizon. Natural, slightly muted landscape colors, no faction colors. A thin double-line border. Subject: {LAND}. No people, no animals. {COMMON}
```
| 카드 | LAND |
|---|---|
| 공터 vacant_lot | an empty lot with a low distant city skyline, a short wooden fence, a stake with a small red flag, scattered weeds |
| 언덕 hill | rolling layered hills with a winding pale path up the middle, a soft sun, a few small round trees |
| 강가 riverside | a river widening toward the viewer between green banks, light ripples, tall reeds at both edges |
| 숲 forest | three layers of pine trees from pale to dark green |
| 모래밭 sandbank | layered sand dunes with ripple lines and a low orange sun |
| 폐허 ruins | three broken stone columns, a fallen block, rubble and climbing vines at dusk |
