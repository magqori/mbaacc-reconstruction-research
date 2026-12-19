"""Curated browser-shell positions for menus, selection, options, and overlays."""

from __future__ import annotations


def B(screen, element, role, x, y, width=None, height=None, *, kind="box", locator="", evidence="", anchor_h="left", anchor_v="top", confidence="High", notes=""):
    return {
        "source_kind": "browser-shell",
        "source_file": "reconstruction/game/game.js",
        "coordinate_space": "browser-800x600",
        "screen": screen,
        "element": element,
        "role": role,
        "position_kind": kind,
        "x": x, "y": y, "width": width, "height": height,
        "anchor_h": anchor_h, "anchor_v": anchor_v,
        "locator": locator,
        "evidence": evidence or locator,
        "confidence": confidence,
        "notes": notes,
    }


MAIN_ROWS = [
    ("arcade", "ARCADE"), ("versus", "VERSUS"), ("training", "TRAINING"), ("options", "OPTIONS"),
    ("rankings", "RANKINGS"), ("network", "NETWORK MODE"), ("return_title", "RETURN TO TITLE"), ("exit", "EXIT GAME"),
]
VERSUS_ROWS = [
    ("pvp", "PLAYER VS PLAYER"), ("pvc", "PLAYER VS CPU"), ("cvc", "CPU VS CPU"),
    ("replays", "REPLAYS"), ("return", "RETURN"),
]
OPTION_LABELS = [
    "DIFFICULTY", "DAMAGE LEVEL", "WIN COUNT", "WIN COUNT (VS)", "TIMER SPEED", "SE VOLUME", "BGM VOLUME",
    "STAGE ANIMATION", "CHARACTER FILTER", "REPLAY SAVE", "VIEW FPS", "FRAME RATE", "ASPECT RATIO",
    "SCREEN FILTER", "RESOLUTION", "SCREEN MODE", "CHANGE SCREEN", "DEFAULT", "KEY CONFIG", "EXIT",
]
KEY_ACTION_LABELS = [
    "UP", "DOWN", "LEFT", "RIGHT", "A / WEAK", "B / MEDIUM", "C / STRONG", "D / SHIELD",
    "QUICK ACTION", "START", "FUNCTION 1", "FUNCTION 2",
]


def browser_positions_a():
    out = [
        B("global", "browser_canvas", "Browser shell canvas logical frame", 0, 0, 800, 600, kind="full_frame", locator="const WIDTH = 800;", evidence="WIDTH=800, HEIGHT=600; canvas backing space."),
        B("global", "browser_scene_native_frame", "Native scene coordinate frame inside browser shell", 0, 0, 640, 480, kind="full_frame", locator="const NATIVE_WIDTH = 640;", evidence="NATIVE_WIDTH=640, NATIVE_HEIGHT=480; battle/story world space."),
        B("global", "browser_scene_scale", "Scene-to-canvas scale factor 1.25", None, None, None, None, kind="scale", locator="const SCENE_SCALE = WIDTH / NATIVE_WIDTH;", evidence="SCENE_SCALE = 800 / 640 = 1.25.", notes="1 native scene pixel maps to 1.25 browser canvas pixels."),
        B("global", "browser_character_anchor", "Battle character ground anchor", 400, 500, kind="anchor", locator="const CHARACTER_ANCHOR_Y = 500;", anchor_h="center", anchor_v="baseline", evidence="CHARACTER_ANCHOR_X=WIDTH/2=400; CHARACTER_ANCHOR_Y=500."),
        B("global", "browser_fight_sprite_anchor_y", "Fight sprite baseline anchor", None, 217, kind="anchor", locator="const FIGHT_SPRITE_ANCHOR_Y = 217;", anchor_h="center", anchor_v="baseline", evidence="FIGHT_SPRITE_ANCHOR_Y=217."),
        B("global", "browser_css_canvas", "CSS canvas area, aspect locked to 4:3", 0, 0, 800, 600, kind="viewport", locator="#gameCanvas", evidence="game.css sets width min(100vw,100vh*4/3), height min(100vh,100vw*3/4).", confidence="Medium"),
        B("title", "title_screen_frame", "Full-screen title composition", 0, 0, 800, 600, kind="full_frame", locator="function drawTitle(context)", evidence="drawTitle fills full 800x600 frame for all three title phases."),
        B("title", "title_logo_intro", "Title logo during purple intro", 34, 82, 732, 293, locator="context.drawImage(logo, 34, 82 + Math.sin(seconds * 1.9) * 4, 732, 293);"),
        B("title", "title_press_start_left", "PRESS START BUTTON (left intro)", 114, 40, kind="baseline", locator="drawNativePressStart(context, 'PRESS START BUTTON', 114, 40, 'left');", anchor_h="left", anchor_v="baseline", confidence="Medium"),
        B("title", "title_press_start_right", "PRESS START BUTTON (right intro)", 652, 40, kind="baseline", locator="drawNativePressStart(context, 'PRESS START BUTTON', 652, 40, 'right');", anchor_h="right", anchor_v="baseline", confidence="Medium"),
        B("title", "title_crest_frame", "Crest title phase frame", 0, 0, 800, 600, kind="full_frame", locator="if (introTime < 5000)", evidence="Crest background fills 800x600."),
        B("title", "title_crest_logo", "Title logo in crest phase", 40, 116, 720, 288, locator="context.drawImage(logo, 40, 116 + Math.sin(seconds * 1.7) * 3, 720, 288);", confidence="Medium"),
        B("title", "title_crest_press_any", "PRESS ANY BUTTON in crest phase", 400, 512, kind="baseline", locator="drawNativePressStart(context, 'PRESS ANY BUTTON', WIDTH / 2, 512, 'center');", anchor_h="center", anchor_v="baseline"),
        B("title", "title_ring_center", "Rotating ranking ring center on final title", 400, 270, 392, 392, locator="context.drawImage(circle, -196, -196, 392, 392);", anchor_h="center", anchor_v="center", confidence="Medium", notes="Centered at (400,270), diameter 392."),
        B("title", "title_logo_final", "Main title logo on final screen", 18, -18, 764, 306, locator="context.drawImage(logo, 18, -18, 764, 306);"),
        B("title", "title_rule_top", "Title horizontal rule y=249", 128, 249, 544, 2, locator="context.fillRect(128, 249, 544, 2);"),
        B("title", "title_rule_bottom", "Title horizontal rule y=292", 128, 292, 544, 2, locator="context.fillRect(128, 292, 544, 2);"),
        B("title", "title_actress_again", "Actress Again subtitle baseline", 400, 281, kind="baseline", locator="drawNativeItalicText(context, 'Actress Again', 400, 281, {", anchor_h="center", anchor_v="baseline"),
        B("title", "title_current_code_bar", "Red Current Code plate", 358, 297, 126, 20, locator="context.fillRect(358, 297, 126, 20);"),
        B("title", "title_current_code_text", "Current Code baseline", 421, 314, kind="baseline", locator="drawNativeItalicText(context, 'Current Code', 421, 314, {", anchor_h="center", anchor_v="baseline"),
        B("title", "title_tagline", "Hologram Summer tagline baseline", 425, 345, kind="baseline", locator="drawOutlinedText(context, 'Hologram Summer Again, Tri Hermes Black Land.', 425, 345, {", anchor_h="center", anchor_v="baseline"),
        B("title", "title_press_any_final", "PRESS ANY BUTTON on final title", 400, 428, kind="baseline", locator="drawNativePressStart(context, 'PRESS ANY BUTTON', 400, 428, 'center');", anchor_h="center", anchor_v="baseline"),
        B("title", "title_revision", "Revision label baseline", 8, 592, kind="baseline", locator="drawNativeItalicText(context, 'Rev.1.4.0', 8, 592, {", anchor_h="left", anchor_v="baseline"),
        B("title", "title_copyright", "Copyright baseline", 788, 590, kind="baseline", locator="drawOutlinedText(context, '©TYPE-MOON/ECOLE, 1999-2012', WIDTH - 12, 590, {", anchor_h="right", anchor_v="baseline"),
        B("mainMenu", "main_menu_header", "MAIN MENU header baseline", 42, 54, kind="baseline", locator="drawNativeHeader(context, 'MAIN MENU', { y: 54, lineY: 64 });", anchor_v="baseline"),
        B("mainMenu", "main_menu_header_rule", "Header rule", 0, 64, 800, 2, locator="const lineY = options.lineY ?? 64;"),
        B("mainMenu", "main_menu_press_start", "PRESS START BUTTON", 400, 27, kind="baseline", locator="drawNativePressStart(context, 'PRESS START BUTTON', WIDTH / 2, 27, 'center');", anchor_h="center", anchor_v="baseline"),
        B("mainMenu", "main_menu_list", "Main menu row list (8 rows)", 82, 117, 800, 226, locator="const displayRows = snapshot.mainRows.map", notes="Rows at y=117,143,169,195,221,247,299,325; rowHeight=26; selection bar height=17 offset=17."),
        B("mainMenu", "main_menu_info_panel", "Information panel", 0, 464, 800, 120, locator="drawNativeInfoPanel(context, row?.description ?? '');", evidence="topLine=486, bottomLine=566; shade begins at topLine-22=464.", confidence="Medium"),
        B("mainMenu", "main_menu_info_label", "Information label", 48, 484, kind="baseline", locator="drawNativeItalicText(context, label, 48, topLine - 2, {", anchor_h="left", anchor_v="baseline"),
        B("mainMenu", "main_menu_info_text", "Information description line 1", 64, 520, kind="baseline", locator="drawNativeMonoText(context, line, 64, topLine + 34 + index * 22, {", anchor_h="left", anchor_v="baseline", notes="Second wrapped line baseline y=542."),
        B("versusMenu", "versus_menu_header", "MAIN MENU header on versus menu", 42, 54, kind="baseline", locator="drawNativeHeader(context, 'MAIN MENU', { y: 54, lineY: 64 });", confidence="Medium"),
        B("versusMenu", "versus_menu_press_start", "PRESS START BUTTON", 400, 27, kind="baseline", locator="drawNativePressStart(context, 'PRESS START BUTTON', WIDTH / 2, 27, 'center');", anchor_h="center", anchor_v="baseline"),
        B("versusMenu", "versus_menu_list", "Versus menu row list (5 rows)", 74, 113, 800, 130, locator="rowPositions: [113, 139, 165, 191, 243]", notes="Row baselines 113,139,165,191,243; selection bar height 17 offset 17."),
        B("characterSelect", "csel_background", "Character select full-screen background", 0, 0, 800, 600, kind="full_frame", locator="function drawCharacterSelectComposition(context, snapshot, options = {})", evidence="drawNativeBackground csel_bg00 fills 800x600."),
        B("characterSelect", "csel_floor_ring", "Animated purple floor ring center", 400, 518, 332, 76, kind="anchor", locator="drawCselFloorRing(context, WIDTH / 2, 518);", anchor_h="center", anchor_v="center", notes="Outer glow ellipse 166x38 at (400,518); disks radius 146 and 118 scaled vertically 0.25."),
        B("characterSelect", "csel_portrait_grid", "Character portrait grid origin", 288, 55, 264, 270, kind="grid", locator="const gridX = 288;", notes="6 columns x 6 rows; cell 37x42; gaps 7x3; covers 32 selectable fighters."),
        B("characterSelect", "csel_random_slot", "Random character slot", 378, 335, 44, 44, locator="const randomX = 378;", notes="Question-mark label baseline at (400,393); click target height 62."),
        B("characterSelect", "csel_main_portrait", "Large selected-character artwork", 424, -34, 560, 560, locator="context.drawImage(portrait, 424, -34 + hover, 560, 560);"),
        B("characterSelect", "csel_preview_anchor", "Animated csel preview anchor", 702, 501, kind="anchor", locator="drawCselPreview(context, previewEntry, 702, 501, state.frameTime, 1.25)", anchor_h="center", anchor_v="baseline", notes="Preview scale 1.25; fallback thumbnail at (676,334,142,142)."),
        B("characterSelect", "csel_fallback_thumbnail", "Portrait thumbnail fallback", 676, 334, 142, 142, locator="context.drawImage(portrait, 676, 334 + hover * 0.5, 142, 142);", confidence="Medium"),
        B("characterSelect", "csel_chain_a", "Chain strip column anchor A", -18, 0, 44, 704, kind="grid", locator="for (const x of [-18, 72, 655, 730])", notes="Repeated vertically with 704px period; x columns -18,72,655,730."),
        B("characterSelect", "csel_chain_b", "Chain strip column anchor B", 132, 0, 22, 704, kind="grid", locator="for (const x of [132, 610])", notes="Repeated vertically with 704px period; x columns 132,610."),
        B("characterSelect", "csel_lore_text", "Decorative lore text lines", -6, 323, kind="baseline", locator="drawNativeItalicText(context, '...circuit, and choose your partner.', -6, 323, {", notes="Three baselines at y=323,348,372; x=-6,-4,4."),
        B("characterSelect", "csel_player1_header", "1PLAYER SIDE header", 18, 40, kind="baseline", locator="drawNativeItalicText(context, '1PLAYER SIDE', 18, 40, {", anchor_v="baseline"),
        B("characterSelect", "csel_player2_header", "2PLAYER SIDE header", 782, 40, kind="baseline", locator="drawNativeItalicText(context, '2PLAYER SIDE', WIDTH - 18, 40, {", anchor_h="right", anchor_v="baseline"),
        B("characterSelect", "csel_title", "Character Select heading", 400, 44, kind="baseline", locator="drawNativeItalicText(context, '—Character Select—', WIDTH / 2, 44, {", anchor_h="center", anchor_v="baseline"),
        B("characterSelect", "csel_time_limit", "TIME LIMIT label", 400, 407, kind="baseline", locator="drawNativeItalicText(context, 'TIME LIMIT', WIDTH / 2, 407, {", anchor_h="center", anchor_v="baseline"),
        B("characterSelect", "csel_infinity", "Infinity symbol", 400, 452, kind="baseline", locator="drawOutlinedText(context, '∞', WIDTH / 2, 452, {", anchor_h="center", anchor_v="baseline"),
        B("characterSelect", "csel_name_jp", "Selected fighter Japanese name", 700, 535, kind="baseline", locator="drawNativeItalicText(context, CHARACTER_JP_NAMES[entry.slot] ?? entry.displayName, 700, 535, {", anchor_v="baseline"),
        B("characterSelect", "csel_name_en", "Selected fighter English name", 664, 567, kind="baseline", locator="drawNativeItalicText(context, entry.displayName.toUpperCase(), 664, 567, {", anchor_v="baseline"),
        B("characterSelect", "csel_style_color", "Selected style and color label", 674, 590, kind="baseline", locator="drawNativeItalicText(context, `${style.short}   Color ${String(selection.paletteIndex + 1).padStart(2, '0')}`", anchor_v="baseline"),
        B("styleSelect", "style_panel", "Style select parallelogram panel", 118, 148, 430, 258, locator="const panelX = 118;", notes="Panel corners (144,148),(548,148),(522,406),(118,406)."),
        B("styleSelect", "style_heading", "Style Select heading baseline", 356, 182, kind="baseline", locator="drawNativeItalicText(context, 'Style Select  ▲▼', panelX + 238, panelY + 34, {", anchor_h="center", anchor_v="baseline"),
        B("styleSelect", "style_description_box", "Style description panel", 152, 355, 350, 43, locator="context.fillRect(panelX + 34, panelY + 207, panelW - 80, 43);"),
        B("colorSelect", "color_panel", "Color select panel", 150, 160, 390, 230, locator="const panelX = 150;"),
        B("colorSelect", "color_heading", "Color Select heading baseline", 345, 192, kind="baseline", locator="drawNativeItalicText(context, 'Color Select', panelX + panelW / 2, panelY + 32, {", anchor_h="center", anchor_v="baseline"),
        B("colorSelect", "color_counter_box", "Color number box", 184, 208, 176, 28, locator="context.fillRect(panelX + 34, panelY + 48, 176, 28);"),
        B("colorSelect", "color_grid", "8x8 palette swatch grid origin", 176, 248, 252, 116, kind="grid", locator="const gridX = panelX + 26;", notes="64 swatches; 28x11 cells; 4px gap; 8 columns."),
        B("colorSelect", "color_random_label", "RANDOM COLOR baseline", 345, 373, kind="baseline", locator="drawNativeItalicText(context, 'RANDOM COLOR', panelX + panelW / 2, panelY + panelH - 17, {", anchor_h="center", anchor_v="baseline"),
        B("stageSelect", "stage_select_list", "Stage list panel rows (17 visible)", 42, 104, 168, 357, kind="grid", locator="const listY = 104;", notes="Row baselines 104+21*i; name capture (42,rowY-16,168,19); selection bar height 18."),
        B("stageSelect", "stage_preview_outer", "Stage preview frame", 476, 334, 264, 106, locator="context.fillRect(476, 334, 264, 106);"),
        B("stageSelect", "stage_preview_inner", "Stage preview image area", 480, 338, 256, 98, locator="context.rect(480, 338, 256, 98);", confidence="High"),
        B("stageSelect", "stage_jp_name", "Japanese stage name image", 654, 303, 132, 24, locator="if (jpName) context.drawImage(jpName, 654, 303, 132, 24);"),
        B("stageSelect", "stage_left_art", "P1 faded character art", -42, 236, 330, 330, locator="context.drawImage(leftArt, -42, 236, 330, 330);"),
        B("stageSelect", "stage_right_art", "P2 faded character art", 512, 234, 330, 330, locator="context.drawImage(rightArt, 512, 234, 330, 330);"),
        B("stageSelect", "stage_p1_name", "P1 Japanese name baseline", 38, 548, kind="baseline", locator="drawNativeItalicText(context, CHARACTER_JP_NAMES[p1Entry.slot] ?? p1Entry.displayName, 38, 548, {", anchor_v="baseline"),
        B("stageSelect", "stage_p2_name", "P2 Japanese name baseline", 762, 548, kind="baseline", locator="drawNativeItalicText(context, CHARACTER_JP_NAMES[p2Entry.slot] ?? p2Entry.displayName, WIDTH - 38, 548, {", anchor_h="right", anchor_v="baseline"),
        B("options", "options_header", "OPTIONS header baseline", 42, 53, kind="baseline", locator="drawNativeHeader(context, 'OPTIONS', { y: 53, lineY: 64 });"),
        B("options", "options_list", "Option list area", 122, 81, 678, 384, kind="grid", locator="rowPositions: [81, 101, 121, 141, 161, 186, 206, 230, 250, 270, 290, 310, 334, 354, 378, 398, 420, 435, 450, 465]", notes="20 rows; label x=122; value center x=514; bracket offsets +/-92."),
        B("options", "options_ren_art", "Animated Ren option artwork", 548, 166, 320, 386, locator="context.drawImage(keyed, 548, 166, 320, 386);"),
        B("keyConfig", "keyconfig_tabs", "Player tabs", 62, 74, 150, 28, kind="grid", locator="const tabX = 62 + player * 166;", notes="Four tabs x=62,228,394,560; y=74; 150x28."),
        B("keyConfig", "keyconfig_panel", "Binding table panel", 56, 112, 688, 350, locator="context.fillRect(56, 112, 688, 350);"),
        B("keyConfig", "keyconfig_bindings", "24 binding labels and values", 84, 139, 600, 312, kind="grid", locator="const x = 84 + column * 332;", notes="2 columns x 12 rows; x=84/416; baseline y=139+26*row; value x=label+268."),
        B("trainingMenu", "training_menu_header", "TRAINING MENU baseline", 50, 34, kind="baseline", locator="drawNativeItalicText(context, 'TRAINING MENU', 50, 34, {", anchor_v="baseline"),
        B("trainingMenu", "training_menu_list", "Training menu list", 158, 76, 350, 387, kind="grid", locator="x: 158,", notes="18 visible rows; rowHeight 21.5; value x=508; selection height 17 offset 16."),
        B("trainingMenu", "training_info_strip", "Training information strip", 0, 446, 800, 108, locator="drawOverlayInfoStrip(context, row?.description ?? '', 476, 471, 514, 554);"),
        B("pause", "pause_header", "Pause menu header baseline", 50, 196, kind="baseline", locator="drawNativeItalicText(context, '1P PAUSE MENU', 50, 196, {", anchor_v="baseline"),
        B("pause", "pause_list", "Centered pause menu rows", 0, 218, 800, 88, kind="grid", locator="x: 0,", notes="Centered labels; 4 visible rows; rowHeight 22; selection height 18 offset 16."),
        B("pause", "pause_info_strip", "Pause information strip", 0, 280, 800, 151, locator="drawOverlayInfoStrip(context, rows[state.shell.pause.cursor]?.description ?? '', 310, 331, 373, 431);"),
    ]
    # Main and versus menu rows.
    main_ys = [117, 143, 169, 195, 221, 247, 299, 325]
    for index, ((key, label), y) in enumerate(zip(MAIN_ROWS, main_ys)):
        out.append(B("mainMenu", f"main_menu_row_{index:02d}_{key}", f"Main menu row: {label}", 82, y, 800, 17, kind="baseline", locator="rowPositions: [117, 143, 169, 195, 221, 247, 299, 325]", evidence=f"Row {index} baseline y={y}, label x=82.", anchor_v="baseline"))
    versus_ys = [113, 139, 165, 191, 243]
    for index, ((key, label), y) in enumerate(zip(VERSUS_ROWS, versus_ys)):
        out.append(B("versusMenu", f"versus_menu_row_{index:02d}_{key}", f"Versus menu row: {label}", 74, y, 800, 17, kind="baseline", locator="rowPositions: [113, 139, 165, 191, 243]", evidence=f"Row {index} baseline y={y}, label x=74.", anchor_v="baseline"))
    # Character grid slots (32 selectable characters).
    for slot in range(32):
        col, row = slot % 6, slot // 6
        x, y = 288 + col * 44, 55 + row * 45
        out.append(B("characterSelect", f"csel_slot_{slot:02d}", f"Character portrait grid slot {slot}", x, y, 37, 42, locator="const cellWidth = 37;", notes=f"column={col}, row={row}; cell gap 7x3; cursor tag 31x21."))
    # Style rows.
    for index in range(3):
        y = 230 + index * 43
        out.append(B("styleSelect", f"style_row_{index}", f"Style choice row {index}", 140, y - 25, 374, 35, locator="const rowY = panelY + 82 + index * 43;", notes=f"Row baseline {y}; text x=152 and x=158."))
    # Option rows (16 options + 4 action rows).
    option_ys = [81, 101, 121, 141, 161, 186, 206, 230, 250, 270, 290, 310, 334, 354, 378, 398, 420, 435, 450, 465]
    for index, (label, y) in enumerate(zip(OPTION_LABELS, option_ys)):
        out.append(B("options", f"option_row_{index:02d}_{label.lower().replace(' ', '_').replace('(', '').replace(')', '')}", f"Option row: {label}", 122, y, 460, 15, kind="baseline", locator="rowPositions: [81, 101, 121, 141, 161, 186, 206, 230, 250, 270, 290, 310, 334, 354, 378, 398, 420, 435, 450, 465]", anchor_v="baseline", notes="Label x=122; value centered at x=514."))
    # Key-config bindings (24 per player).
    for value_index in range(24):
        col, row = (0, value_index) if value_index < 12 else (1, value_index - 12)
        label = KEY_ACTION_LABELS[value_index] if value_index < 12 else f"EXTRA {value_index - 9:02d}"
        out.append(B("keyConfig", f"keyconfig_binding_{value_index:02d}", f"Key binding: {label}", 84 + col * 332, 139 + row * 26, 260, 23, kind="baseline", locator="const y = 139 + row * 26;", anchor_v="baseline", notes="Value x=label x+268; click box x-8,y-20,292x25."))
    return out
