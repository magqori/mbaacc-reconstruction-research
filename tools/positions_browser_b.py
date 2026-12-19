"""Curated browser-shell positions for battle, story, results, and secondary screens."""

from __future__ import annotations

from positions_browser_a import B


ARCADE_NODES = [
    (498, 292, "Prairie"), (566, 310, "Blossom park"), (644, 332, "Sky gate"),
    (626, 377, "Night avenue"), (474, 414, "Midnight park"), (398, 456, "Back alley"),
    (604, 462, "Shrine"), (468, 518, "Temple"), (338, 364, "Library"), (350, 486, "Night home"),
]


def browser_positions_b():
    out = [
        B("commandList", "command_list_rows", "Command list visible rows (7)", 30, 140, 740, 317, kind="grid", locator="const y = 140 + rowIndex * 46;", notes="Row box x=30 y=140+46i w=740 h=41; name x=46; command right edge 758; EX-Edge right x=754."),
        B("commandList", "command_list_header", "Character/style header", 782, 87, kind="baseline", locator="drawNativeItalicText(context, CHARACTER_JP_NAMES[entry?.slot] ?? entry?.displayName ?? 'COMMAND', WIDTH - 22, 87, {", anchor_h="right", anchor_v="baseline"),
        B("commandList", "command_list_scrollbar", "Command list scrollbar", 782, 140, 4, 317, locator="context.fillRect(WIDTH - 18, 140, 4, 317);"),
        B("ranking", "ranking_background_circle", "Illustrated ranking circle", -52, 48, 278, 506, locator="context.drawImage(circle, -52, 48, 278, 506);"),
        B("ranking", "ranking_character_art", "Ranking character artwork", 402, -12, 430, 430, locator="context.drawImage(charArt, 402, -12, 430, 430);"),
        B("ranking", "ranking_title", "RANKING RECORDS baseline", 26, 59, kind="baseline", locator="drawNativeItalicText(context, 'RANKING RECORDS', 26, 59, {", anchor_v="baseline"),
        B("ranking", "ranking_first_row", "First-place score block", 24, 229, 760, 50, locator="const y = 229;", notes="1ST at x=24; score x=112; MBA x=428; bar y=277 height 10."),
        B("ranking", "ranking_rows", "Ranking rows 2-6", 92, 300, 708, 218, kind="grid", locator="const y = 300 + (rowIndex - 1) * 50;", notes="Rows every 50px; ordinal x=92; score x=144; MBA x=326; name x=464; bar y+18."),
        B("replaySelect", "replay_list", "Replay file list", 76, 118, 800, 290, kind="grid", locator="x: 76, y: 118, width: WIDTH, rowHeight: 29", notes="10 visible rows; rowHeight 29; selection height 18 offset 16."),
        B("result", "result_overlay", "Result background dark overlay", 0, 0, 800, 600, kind="full_frame", locator="function drawResult(context, snapshot)", evidence="Battle frame plus 35% black overlay; full-screen presentation."),
        B("result", "result_title", "You Win/You Lose/Draw Game baseline", 42, 112, kind="baseline", locator="drawOutlinedText(context, result.matchDraw ? 'Draw Game' : title, 42, 112, {", anchor_v="baseline"),
        B("result", "result_title_rule", "Result title rule", 0, 139, 404, 2, locator="context.fillRect(0, 139, 404, 2);"),
        B("result", "result_winner_label", "Winner label baseline", 58, 173, kind="baseline", locator="drawNativeItalicText(context, 'Winner', 58, 173, {", anchor_v="baseline"),
        B("result", "result_winner_name", "Winner name baseline", 74, 203, kind="baseline", locator="drawNativeItalicText(context, winner?.character.displayName.toUpperCase() ?? 'DRAW', 74, 203, {", anchor_v="baseline"),
        B("result", "result_quote", "Victory quote text block", 492, 46, 280, 70, locator="const quoteLines = wrapText(context, quote, 280).slice(0, 5);", notes="Up to 5 lines at x=492, baselines 46+14*i."),
        B("result", "result_action_bar", "Bottom result action bar", 0, 548, 800, 52, locator="context.fillRect(0, 548, WIDTH, 52);", notes="Buttons split across width minus 40; labels baseline y=580; selection bar y=555 h=17."),
        B("story", "story_dialogue_box", "Top story dialogue box", 0, 0, 800, 210, locator="context.fillRect(0, 0, WIDTH, 210);", notes="Top/bottom rules at y=30 and y=209; notch extends from (80,210) to (80,276) to (114,210)."),
        B("story", "story_dialogue_text", "Story text lines", 18, 83, 746, 155, locator="drawNativeMonoText(context, line, 18, 83 + index * 31, {", notes="Up to 5 lines; x=18; baselines 83,114,145,176,207."),
        B("story", "story_face_layer", "Story face portrait layer (640x480 design scaled 1.25)", 0, 0, 800, 600, kind="full_frame", locator="context.drawImage(image, face.x * SCENE_SCALE", notes="Native face coordinates multiplied by SCENE_SCALE=1.25; speaker alpha 0.98, non-speaker 0.55."),
        B("story", "story_name_plate", "Speaker name image", 164, 552, kind="anchor", locator="context.drawImage(nameImage, 164, 552", notes="Native image drawn at 1.1x scale; fallback text baseline (168,570)."),
        B("story", "story_press_start", "PRESS START BUTTON", 764, 27, kind="baseline", locator="drawNativePressStart(context, 'PRESS START BUTTON', WIDTH - 36, 27, 'right');", anchor_h="right", anchor_v="baseline"),
        B("credits", "credits_base", "Credits full-screen backdrop", 0, 0, 800, 600, kind="full_frame", locator="function drawCredits(context, snapshot)", evidence="ed_staff00 background plus 65% black overlay."),
        B("credits", "credits_header", "STAFF ROLL heading", 400, 58, kind="baseline", locator="drawNativeItalicText(context, 'STAFF ROLL', WIDTH / 2, 58, {", anchor_h="center", anchor_v="baseline"),
        B("credits", "credits_roll", "Scrolling staff entries", 400, 582, kind="baseline", locator="const y = HEIGHT - 18 + index * 34 - scroll;", anchor_h="center", anchor_v="baseline", notes="Entries at y=582+34*i-scroll; faded in/out between y=98 and 580."),
        B("versusSplash", "versus_intro_name_bars", "Upper/lower versus name bars", 0, 0, 800, 74, kind="box", locator="context.fillRect(0, 0, WIDTH, 74);", notes="Lower bar at y=526 h=74; P1 name baseline 48; P2 name baseline 578; PLEASE WAIT at x=718 y=29."),
        B("versusSplash", "versus_p1_art", "P1 versus artwork", -38, 22, 590, 590, locator="if (p1Art) context.drawImage(p1Art, p1X, 22 + bob, 590, 590);", notes="Slides in from left by -170px during first 520ms."),
        B("versusSplash", "versus_p2_art", "P2 versus artwork", 248, 22, 590, 590, locator="if (p2Art) context.drawImage(p2Art, p2X, 22 - bob, 590, 590);", notes="Slides in from right by +170px during first 520ms."),
        B("versusSplash", "versus_logo", "VERSUS emblem center", 400, 324, kind="anchor", locator="context.translate(WIDTH / 2, 324);", anchor_h="center", anchor_v="center", notes="Second phase uses center (400,324), bars y=0..76 and y=522..600, art y=30."),
        B("versusSplash", "versus_stage_label", "Stage label baseline", 400, 350, kind="baseline", locator="drawNativeMonoText(context, battle.stage.dataFile.toUpperCase(), WIDTH / 2, 350, {", anchor_h="center", anchor_v="baseline"),
        B("arcadeRoute", "arcade_header_bar", "Arcade route top header bar", 0, 0, 800, 65, locator="context.fillRect(0, 0, WIDTH, 65);"),
        B("arcadeRoute", "arcade_character_art", "Arcade route character art", -38, 34, 450, 450, locator="context.drawImage(p1Art, -38, 34, 450, 450);"),
        B("arcadeRoute", "arcade_character_name_jp", "Arcade route Japanese name", 62, 535, kind="baseline", locator="drawNativeItalicText(context, CHARACTER_JP_NAMES[battle.p1.character.slot] ?? battle.p1.character.displayName, 62, 535, {", anchor_v="baseline"),
        B("arcadeRoute", "arcade_character_name_en", "Arcade route English name", 62, 561, kind="baseline", locator="drawNativeItalicText(context, battle.p1.character.displayName.toUpperCase(), 62, 561, {", anchor_v="baseline"),
        B("arcadeRoute", "arcade_stage_plan_panel", "Right arcade stage plan panel", 650, 82, 136, 186, locator="context.fillRect(650, 82, 136, 186);", notes="Up to 5 rows at y=108+32*i; STAGE label x=662, opponent baseline y+13."),
        B("arcadeRoute", "arcade_next_stage", "NEXT STAGE label", 778, 570, kind="baseline", locator="drawNativeItalicText(context, 'NEXT STAGE', WIDTH - 22, 570, {", anchor_h="right", anchor_v="baseline"),
        B("battle", "battle_face_left", "P1 top-left character face", 0, 0, 256, 128, locator="if (face1Image) context.drawImage(face1Image, 0, 0, 256, 128);"),
        B("battle", "battle_face_right", "P2 mirrored top-right character face", 544, 0, 256, 128, locator="context.drawImage(face2Image, 0, 0, 256, 128);", notes="Mirrored with translate(WIDTH,0), scale(-1,1), so occupies x=544..800."),
        B("battle", "battle_score_p1", "P1 score baseline", 178, 31, kind="baseline", locator="drawNativeItalicText(context, `1P SCORE ${formatHudScore(score1)}`, 178, 31, {", anchor_v="baseline"),
        B("battle", "battle_score_p2", "P2 score baseline", 622, 31, kind="baseline", locator="drawNativeItalicText(context, `2P SCORE ${formatHudScore(score2)}`, WIDTH - 178, 31, {", anchor_h="right", anchor_v="baseline"),
        B("battle", "battle_lifebar_left", "P1 life and red-life bar", 46, 79, 320, 19, locator="const x = mirror ? 434 : 46;", notes="Inner 314x13; guard bar at x=46 y=102 w=166 h=7."),
        B("battle", "battle_lifebar_right", "P2 life and red-life bar", 434, 79, 320, 19, locator="const x = mirror ? 434 : 46;", notes="Mirrored; guard bar at x=588 y=102 w=166 h=7."),
        B("battle", "battle_timer", "Round timer/glow disc center", 400, 94, 98, 98, kind="anchor", locator="const centerX = WIDTH / 2;", anchor_h="center", anchor_v="center", notes="Disc radius 48; glow radius 62; timer baseline y=108; STAGE baseline y=65; ROUND baseline y=127."),
        B("battle", "battle_stage_label", "Stage number baseline", 400, 65, kind="baseline", locator="drawNativeItalicText(context, `STAGE ${battle.stage.id}`, centerX, 65, {", anchor_h="center", anchor_v="baseline"),
        B("battle", "battle_round_label", "Round number baseline", 400, 127, kind="baseline", locator="drawNativeItalicText(context, `ROUND ${snapshot.round}`, centerX, 127, {", anchor_h="center", anchor_v="baseline"),
        B("battle", "battle_moon_left", "P1 moon-style icon center", 35, 108, kind="anchor", locator="drawHudMoon(context, 35, 108, battle.p1.selection.styleIndex, p1.heatMode > 0);", anchor_h="center", anchor_v="center", notes="48x48 moon sheet cell; glow radius 44."),
        B("battle", "battle_moon_right", "P2 moon-style icon center", 765, 108, kind="anchor", locator="drawHudMoon(context, WIDTH - 35, 108, battle.p2.selection.styleIndex, p2.heatMode > 0);", anchor_h="center", anchor_v="center"),
        B("battle", "battle_meter_left", "P1 magic-circuit gauge", 24, 554, 304, 32, locator="context.fillRect(24, 554, 304, 32);", notes="Fill inner (27,558,298*ratio,24); percentage baseline (176,579); label baseline (30,598)."),
        B("battle", "battle_meter_right", "P2 magic-circuit gauge", 472, 554, 304, 32, locator="context.fillRect(WIDTH - 328, 554, 304, 32);", notes="Fill inner x=WIDTH-27-298*ratio; percentage baseline (624,579); label right baseline (770,598)."),
        B("battle", "battle_combo_left", "P1 combo counter anchor", 72, 196, kind="baseline", locator="const baseX = isP1 ? 72 : WIDTH - 72;", anchor_v="baseline", notes="Hits label at x+34 y=188; underline y=204 x=68..230; damage baseline y=228."),
        B("battle", "battle_combo_right", "P2 combo counter anchor", 728, 196, kind="baseline", locator="const baseX = isP1 ? 72 : WIDTH - 72;", anchor_h="right", anchor_v="baseline", notes="Hits label at x-34 y=188; underline x=570..732; damage baseline y=228."),
        B("battle", "battle_reduce_indicator", "Reduce! indicator", 72, 462, kind="baseline", locator="drawNativeItalicText(context, 'Reduce!', 72, 462, {", anchor_v="baseline"),
        B("battle", "battle_intro_round_banner", "Round intro banner", 0, 246, 800, 104, locator="context.fillRect(0, 246, WIDTH, 104);", notes="Round text baseline (322,323); timer baseline (584,326)."),
        B("battle", "battle_intro_fight_banner", "FIGHT banner", 0, 365, 800, 115, locator="context.fillRect(0, 365, WIDTH, 115);", notes="FIGHT centered baseline (400,456)."),
        B("battle", "battle_ko_text", "K.O./DOUBLE K.O. center", 400, 300, kind="baseline", locator="drawOutlinedText(context, 'K.O.', WIDTH / 2, HEIGHT / 2, {", anchor_h="center", anchor_v="middle"),
        B("battle", "battle_training_input", "Training input display baseline", 22, 547, kind="baseline", locator="drawNativeMonoText(context, `P1 INPUT ${input.direction}", anchor_v="baseline", confidence="Medium"),
        B("battle", "battle_training_status", "Training status display baseline", 778, 547, kind="baseline", locator="drawNativeMonoText(context, `STATE ${p1.stateIndex}", anchor_h="right", anchor_v="baseline", confidence="Medium"),
        B("battle", "battle_world_to_screen", "World-to-canvas transform formula", 400, 500, kind="transform", locator="const toScreen = (worldX, worldY) => ({", anchor_h="center", anchor_v="baseline", notes="x=400+((worldX-cameraX)/128)*1.25; y=500-(worldY/128)*1.25; world units 128 per native pixel; camera half-world 40960."),
        B("overlay", "transition_overlay", "Screen/fade transition overlay", 0, 0, 800, 600, kind="full_frame", locator="function drawTransitionOverlay(context)", evidence="Full-screen black/white alpha overlay during transitions."),
        B("overlay", "fps_counter", "FPS counter", 790, 14, kind="baseline", locator="drawOutlinedText(ctx, `${Math.round(state.fps)} FPS`, WIDTH - 10, 14, {", anchor_h="right", anchor_v="baseline", confidence="Medium"),
    ]
    for index, (x, y, label) in enumerate(ARCADE_NODES):
        out.append(B("arcadeRoute", f"arcade_node_{index:02d}", f"Arcade route node: {label}", x, y, 12, 12, kind="anchor", locator="[498, 292, 'Prairie']", anchor_h="center", anchor_v="center", notes=f"Radius 5 (6 on active node); label baseline at ({x + 11},{y + 4})."))
    for row in range(7):
        out.append(B("commandList", f"command_list_row_{row}", f"Visible command-list row {row}", 30, 140 + row * 46, 740, 41, locator="const y = 140 + rowIndex * 46;"))
    for row in range(17):
        out.append(B("stageSelect", f"stage_list_slot_{row:02d}", f"Visible stage list slot {row}", 42, 104 + row * 21 - 16, 168, 19, locator="const listY = 104;", notes="Name capture at y=rowY-16; row baseline y=104+21*row."))
    return out
