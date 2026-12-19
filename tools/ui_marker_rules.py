"""Classification rules for MBAACC UI image, font, text, and config markers."""

from __future__ import annotations

import re


CHARACTER_SLOTS = {
    0: "SION", 1: "ARC", 2: "CIEL", 3: "AKIHA", 4: "HISUI_AND_KOHAKU", 5: "HISUI", 6: "KOHAKU",
    7: "SHIKI", 8: "MIYAKO", 9: "WARAKIA", 10: "NERO", 11: "V_SION", 12: "WARC", 13: "AKAAKIHA",
    14: "M_HISUI", 15: "NANAYA", 16: "G_AKIHA", 17: "SATSUKI", 18: "LEN", 19: "P_CIEL", 20: "NECO",
    22: "AOKO", 23: "WLEN", 25: "NECHAOS", 27: "G_CHAOS", 28: "KISHIMA", 29: "S_AKIHA", 30: "RIES",
    31: "ROA", 32: "HERMES", 33: "RYOUGI", 34: "MECH_AND_NECO", 35: "MECH_AND_KOHAKU", 51: "P_ARC",
    53: "B_AKIHA", 54: "B_MIYAKO", 55: "B_WARAKIA", 56: "B_AOKO", 57: "B_WLEN", 58: "B_MECH_AND_KOHAKU",
}


def char_name(code: int) -> str:
    return CHARACTER_SLOTS.get(code, f"character code {code:02d}")


def group_key(path: str) -> str:
    parts = path.split("/")
    if len(parts) <= 2:
        return parts[0]
    return "/".join(parts[:2])


def classify_marker(path: str, category: str, extension: str) -> tuple[str, str, str, str]:
    """Return (screen, marker_type, role, rule_id)."""
    low = path.lower()
    name = path.rsplit("/", 1)[-1]
    stem = name.rsplit(".", 1)[0]

    if name.lower() == "thumbs.db":
        return "global", "metadata_artifact", "Windows thumbnail cache artifact", "metadata_artifact"

    # Loose root/config UI markers.
    config_rules = {
        "information/gamemenuinfo.ini": ("mainMenu", "menu_text_config", "Main/versus menu labels and Information descriptions"),
        "information/optioninfo.ini": ("options", "option_text_config", "Option descriptions, font name, and color markup text"),
        "information/pauseinfo.ini": ("pause", "pause_text_config", "Pause menu labels and Information descriptions"),
        "information/training.ini": ("trainingMenu", "training_text_config", "Training menu groups, choices, and descriptions"),
        "information/vsresultinfo.ini": ("result", "result_text_config", "VS result action labels and descriptions"),
        "information/netvsselect.ini": ("network", "network_text_config", "Network mode selection menu labels/descriptions"),
        "information/netvsselectword.ini": ("network", "network_text_config", "Network P2P connection dialog text"),
        "information/netvskillinfoword.ini": ("network", "network_text_config", "Network battle Information panel text"),
        "system/_app.ini": ("global", "window_config", "Windowed mode, 800x600 default resolution, position, aspect, and movie flags"),
        "system/_keyconfig.ini": ("keyConfig", "key_config", "Four-player keyboard binding configuration (24 values per player)"),
        "system/_aagamedata.dat": ("global", "game_data", "Global arcade/game data record"),
        "system/_aaplaydata.dat": ("global", "play_data", "Persistent play-data record opened by FUN_00401110"),
        "system/_sysinfo.txt": ("global", "diagnostic_log", "Generated Direct3D/CPU/OS capability report"),
        "system/headerrepdummy.txt": ("trainingMenu", "replay_header_template", "Dummy-replay header template"),
        "system/headerreplayvs.txt": ("replaySelect", "replay_header_template", "VS replay header template"),
        "system/headerreplaynetvs.txt": ("replaySelect", "replay_header_template", "NetVS replay header template"),
        "charaselect.txt": ("characterSelect", "roster_config", "Selectable character slot/name/file registry"),
        "font.fnt": ("global", "font_descriptor", "Native bitmap font descriptor"),
        "fontl.fnt": ("global", "font_descriptor", "Large native bitmap font descriptor"),
        "fonts.fnt": ("global", "font_descriptor", "Small/native bitmap font descriptor"),
        "_sysfont.ini": ("global", "font_config", "System font configuration"),
        "_finishlist.txt": ("global", "completion_list", "Completion/finish list data"),
    }
    if low in config_rules:
        screen, kind, role = config_rules[low]
        return screen, kind, role, "config_path_exact"

    # Story UI assets.
    match = re.match(r"story/st_face/st_face(\d+)_(\d+)([a-z]?)\.", low)
    if match:
        code, expression = int(match.group(1)), int(match.group(2))
        suffix = match.group(3)
        return "story", "story_face_portrait", f"Story face portrait: {char_name(code)}, expression {expression:02d}{suffix}", "story_face_pattern"
    match = re.match(r"story/st_name/st_name00_(\d+)\.", low)
    if match:
        code = int(match.group(1))
        return "story", "story_nameplate", f"Story speaker nameplate: {char_name(code)}", "story_name_pattern"
    if low.startswith("story/window/"):
        if "st_win00" in low:
            return "story", "story_dialogue_window", "Story main translucent dialogue window frame", "story_window_pattern"
        return "story", "story_dialogue_window", "Story alternate dialogue window frame", "story_window_pattern"

    # GRP root-level markers.
    match = re.match(r"grp/exfade(\d+)\.", low)
    if match:
        return "overlay", "fade_overlay", f"Screen/effect fade texture {match.group(1)}", "grp_root_fade"
    if low == "grp/exfade.bmp":
        return "overlay", "fade_overlay", "Screen/effect fade texture", "grp_root_fade"
    if low.startswith("grp/fontex00"):
        return "global", "font_atlas", "Extended UI font atlas", "grp_root_font"
    if low.startswith("grp/mainmenu/"):
        return "mainMenu", "menu_background", "Main/versus menu manor background", "mainmenu_background"
    if low.startswith("grp/net_vs_select/"):
        return "network", "network_background", "Network versus selection background", "net_vs_background"

    # System markers.
    if low.startswith("grp/system/"):
        system_roles = {
            "dbgfnt": ("global", "debug_font_atlas", "Debug/UI bitmap font sheet"),
            "dbgfnt00": ("global", "debug_font_atlas", "Debug/UI bitmap font sheet 00"),
            "dbgfnt01": ("global", "debug_font_atlas", "Debug/UI bitmap font sheet 01"),
            "dbgfnt02": ("global", "debug_font_atlas", "Debug/UI bitmap font sheet 02"),
            "flare00": ("battle", "system_effect_marker", "System flare/glow effect"),
            "mbaacc_aou": ("global", "system_screen", "System overlay/screen art"),
            "p00dem40": ("battle", "system_effect_marker", "System effect marker P00dem40"),
            "p07nam00": ("battle", "system_effect_marker", "System name/effect marker P07Nam00"),
            "ef21": ("battle", "system_effect_marker", "System effect 21"),
            "eff00": ("battle", "system_effect_marker", "System effect texture 00"),
            "eff01": ("battle", "system_effect_marker", "System effect texture 01"),
            "fade_black00": ("overlay", "fade_overlay", "Black fade mask texture"),
            "linetex": ("global", "system_overlay", "System line texture"),
            "loading_00": ("global", "loading_marker", "Loading screen graphic 00"),
            "loading_01": ("global", "loading_marker", "Loading screen graphic 01"),
            "loading_02": ("global", "loading_marker", "Loading screen graphic 02"),
            "menu_sel": ("mainMenu", "selection_bar", "Native menu selection bar"),
            "menu_window00": ("global", "menu_window", "Native Information/menu window frame"),
            "monitor": ("battle", "system_overlay", "Monitor/system overlay graphic"),
            "test": ("global", "development_marker", "Development/test texture"),
            "win_mark00": ("result", "win_marker", "Win-screen marker texture"),
            "thumbs.db": ("global", "metadata_artifact", "Windows thumbnail cache artifact"),
        }
        screen, kind, role = system_roles.get(stem.lower(), ("global", "system_marker", f"System UI marker {stem}"))
        return screen, kind, role, "grp_system_map"

    # Options.
    if low.startswith("grp/option/"):
        match = re.match(r"ren_option(\d+)", stem.lower())
        if match:
            return "options", "option_animation_frame", f"Options Ren artwork animation frame {match.group(1)}", "option_ren_frame"
        match = re.match(r"opt_nek40_(\d+)", stem.lower())
        if match:
            return "options", "option_animation_frame", f"Options Neco-Arc animation frame {match.group(1)}", "option_neko_frame"
        match = re.match(r"option_n(\d+)", stem.lower())
        if match:
            return "options", "option_bitmap", f"Options bitmap marker {match.group(1)}", "option_bitmap_pattern"
        if stem.lower() == "opt_bg":
            return "options", "options_background", "Options menu background", "options_background"
        if stem.lower().startswith("loading"):
            return "options", "loading_art", "Options loading artwork", "options_loading"
        return "options", "option_asset", f"Options menu asset {stem}", "options_generic"

    # Title and logos.
    if low.startswith("grp/title_aa/"):
        match = re.match(r"title_mainlogo(\d+)", stem.lower())
        if match:
            return "title", "title_logo", f"Title main logo variant {match.group(1)}", "title_logo_pattern"
        if "manu" in stem.lower():
            return "title", "title_menu_graphic", "Title menu graphic", "title_menu"
        return "title", "title_asset", f"Title asset {stem}", "title_generic"
    if low.startswith("grp/logo/"):
        if stem.lower().startswith("logo"):
            return "title", "publisher_logo", f"Startup logo frame {stem[-2:]}", "logo_pattern"
        if "ring" in stem.lower():
            return "title", "crest_logo", "Title crest/ring logo", "logo_ring"
        if "warning" in stem.lower():
            return "title", "warning_background", "Startup warning screen background", "logo_warning"
        return "title", "logo_asset", f"Logo asset {stem}", "logo_generic"

    # Character select and palette assets.
    if low.startswith("grp/c_sel_aa/"):
        match = re.search(r"palette/color_c(\d+)", low)
        if match:
            return "colorSelect", "palette_swatch_strip", f"Character-select palette swatch strip {int(match.group(1)):02d}", "csel_palette"
        match = re.search(r"chara/csel_c(\d+)", low)
        if match:
            code = int(match.group(1))
            return "characterSelect", "csel_character_art", f"Character-select full art: slot {code:02d} ({char_name(code)})", "csel_chara"
        match = re.match(r"csel_c(\d+)", stem.lower())
        if match:
            code = int(match.group(1))
            return "characterSelect", "csel_portrait", f"Character-select artwork slot {code:02d} ({char_name(code)})", "csel_c"
        match = re.match(r"csel_chain(\d+)", stem.lower())
        if match:
            return "characterSelect", "csel_chain_layer", f"Character-select scrolling chain layer {match.group(1)}", "csel_chain"
        match = re.match(r"csel_disk(\d+)", stem.lower())
        if match:
            return "characterSelect", "csel_floor_disk", f"Character-select floor ring disk layer {match.group(1)}", "csel_disk"
        match = re.match(r"csel_icon(\d+)", stem.lower())
        if match:
            return "characterSelect", "csel_icon_sheet", f"Character-select portrait icon sheet {match.group(1)}", "csel_icon"
        match = re.match(r"csel_style(\d+)", stem.lower())
        if match:
            return "styleSelect", "csel_style_graphic", f"Style-select graphic sheet {match.group(1)}", "csel_style"
        match = re.match(r"csel_bg(\d+)", stem.lower())
        if match:
            return "characterSelect", "csel_background", f"Character-select background layer {match.group(1)}", "csel_bg"
        match = re.match(r"_mapsel_n(\d+)", stem.lower())
        if match:
            return "characterSelect", "csel_map_selector", f"Character-select map selector marker {match.group(1)}", "csel_mapsel"
        match = re.match(r"color_mask(\d+)", stem.lower())
        if match:
            return "colorSelect", "color_mask_overlay", f"Color-select mask overlay {match.group(1)}", "csel_color_mask"
        match = re.match(r"csel_cursor(\d+)", stem.lower())
        if match:
            return "characterSelect", "csel_cursor", f"Character-select cursor {match.group(1)}", "csel_cursor"
        match = re.match(r"csel_eg(\d+)", stem.lower())
        if match:
            return "characterSelect", "csel_background_element", f"Character-select background element {match.group(1)}", "csel_eg"
        match = re.match(r"csel_part(\d+)", stem.lower())
        if match:
            return "characterSelect", "csel_particle_layer", f"Character-select particle layer {match.group(1)}", "csel_part"
        match = re.match(r"csel_ef(\d+)", stem.lower())
        if match:
            return "characterSelect", "csel_effect", f"Character-select effect texture {match.group(1)}", "csel_ef"
        match = re.match(r"csel_name(\d+)_(\d+)", stem.lower())
        if match:
            return "characterSelect", "csel_name_graphic", f"Character-select name graphic {match.group(1)}_{match.group(2)}", "csel_name"
        return "characterSelect", "csel_asset", f"Character-select asset {stem}", "csel_generic"

    # Stage select.
    if low.startswith("grp/bgselect/"):
        match = re.match(r"stsel_cursor(\d+)", stem.lower())
        if match:
            return "stageSelect", "stage_select_cursor", f"Stage-select cursor {match.group(1)}", "stsel_cursor"
        match = re.match(r"chr_stsel_view(\d+)", stem.lower())
        if match:
            return "stageSelect", "stage_preview", f"Stage-select preview tile for stage {int(match.group(1)):02d}", "stsel_view"
        match = re.match(r"chr_stsel_en(\d+)", stem.lower())
        if match:
            return "stageSelect", "stage_name_graphic", f"Stage-select English name graphic for stage {int(match.group(1)):02d}", "stsel_en"
        match = re.match(r"chr_stsel_jp(\d+)", stem.lower())
        if match:
            return "stageSelect", "stage_name_graphic", f"Stage-select Japanese name graphic for stage {int(match.group(1)):02d}", "stsel_jp"
        return "stageSelect", "stage_select_asset", f"Stage-select asset {stem}", "stsel_generic"

    # Arcade route map.
    if low.startswith("grp/nextstage_aa/"):
        patterns = [
            (r"map_bg(\d+)", "arcade_map_background", "Arcade route map background tile {0}"),
            (r"map_cs(\d+)", "arcade_route_character_sprite", "Arcade route character sprite {0:02d}"),
            (r"map_c(\d+)", "arcade_route_character_icon", "Arcade route character icon {0:02d}"),
            (r"map_pn(\d+)", "arcade_route_panel_name", "Arcade route panel graphic {0}"),
            (r"map_cn(\d+)", "arcade_route_character_name", "Arcade route character name graphic {0:02d}"),
            (r"map_m(\d+)", "arcade_route_marker", "Arcade route map marker {0:02d}"),
            (r"map_ef(\d+)", "arcade_route_effect", "Arcade route map effect {0:02d}"),
            (r"map_shutter(\d+)", "arcade_route_overlay", "Arcade route shutter overlay {0}"),
            (r"map_bar(\d+)", "arcade_route_overlay", "Arcade route bar overlay {0}"),
            (r"nextstage(\d+)", "arcade_route_card", "Next-stage card {0:02d}"),
        ]
        for pattern, kind, template in patterns:
            match = re.match(pattern, stem.lower())
            if match:
                value = int(match.group(1))
                if kind == "arcade_map_background" and "/bg_name/" in low:
                    return "arcadeRoute", "arcade_bg_name_tile", f"Arcade route bg_name tile {value:04d}", "nextstage_bgname"
                return "arcadeRoute", kind, template.format(value), f"nextstage_{kind}"
        if "map_info" in stem.lower():
            return "arcadeRoute", "arcade_info_panel", f"Arcade route Information panel asset {stem}", "nextstage_info"
        return "arcadeRoute", "arcade_route_asset", f"Arcade route asset {stem}", "nextstage_generic"

    # Versus demo.
    if low.startswith("grp/vsdemo_aa/"):
        patterns = [
            (r"vs_chcolor(\d+)", "versus_character_color_art", "Versus character color artwork {0:02d}"),
            (r"vs_com(\d+)_(\d+)", "versus_command_art", "Versus command/preview artwork {0}_{1}"),
            (r"vs_cut(\d+)", "versus_cutin_art", "Versus cut-in artwork {0:02d}"),
            (r"vs_fl(\d+)", "versus_flash_frame", "Versus flash frame {0:02d}"),
            (r"vs_mask(\d+)", "versus_mask", "Versus mask layer {0}"),
            (r"vs_prf(\d+)p_(\d+)", "versus_profile_art", "Versus profile art {0}p_{1}"),
            (r"vs_name(\d+)_(\d+)", "versus_name_graphic", "Versus name graphic set {0}_{1}"),
            (r"vs_color(\d+)", "versus_color_plate", "Versus color plate {0}"),
            (r"vs_style(\d+)", "versus_style_graphic", "Versus style graphic {0}"),
        ]
        for pattern, kind, template in patterns:
            match = re.match(pattern, stem.lower())
            if match:
                values = tuple(int(group) for group in match.groups())
                return "versusSplash", kind, template.format(*values), f"vsdemo_{kind}"
        fixed = {
            "vs_ber00": ("versus_border", "Versus border line"),
            "vs_black00": ("versus_overlay", "Versus black layer"),
            "vs_cutbg00": ("versus_background", "Versus cut background"),
            "vs_flasha": ("versus_flash_frame", "Versus flash frame A"),
            "vs_flashb": ("versus_flash_frame", "Versus flash frame B"),
        }
        if stem.lower() in fixed:
            kind, role = fixed[stem.lower()]
            return "versusSplash", kind, role, "vsdemo_fixed"
        return "versusSplash", "versus_asset", f"Versus demo asset {stem}", "vsdemo_generic"

    # Battle HUD gauges and faces.
    if low.startswith("grp/gauge_aa/"):
        match = re.search(r"face(\d+)_(\d+)", stem.lower())
        if match:
            code, state = int(match.group(1)), int(match.group(2))
            return "battle", "hud_face_portrait", f"Battle HUD face portrait: slot {code:02d} ({char_name(code)}), state {state:02d}", "gauge_face"
        match = re.match(r"gauge(\d+)", stem.lower())
        if match:
            return "battle", "hud_gauge_sheet", f"Battle HUD gauge/overlay sheet {match.group(1)}", "gauge_sheet"
        return "battle", "hud_asset", f"Battle HUD asset {stem}", "gauge_generic"

    # Round call and KO.
    if low.startswith("grp/roundcall_aa/"):
        patterns = [
            (r"ko_name(\d+)", "round_ko_name", "KO/winner name graphic {0:02d}"),
            (r"ko_ef(\d+)(\d+)", "round_ko_effect_frame", "Full-screen KO effect frame {0}{1}"),
            (r"ko_logo(\d+)", "round_ko_logo", "KO logo/lettering {0}"),
            (r"rd_st(\d+)", "round_stage_graphic", "Round-call stage graphic {0:02d}"),
            (r"rd_disk(\d+)", "round_disk_layer", "Round-call disk layer {0}"),
            (r"rd_font(\d+)_(\d+)", "round_font_sheet", "Round-call font sheet {0}_{1}"),
            (r"rd_program(\d+)", "round_program_graphic", "Round-call program/VS graphic {0}"),
            (r"rd_eff(\d+)", "round_effect", "Round-call effect overlay {0:02d}"),
        ]
        for pattern, kind, template in patterns:
            match = re.match(pattern, stem.lower())
            if match:
                values = tuple(int(group) for group in match.groups())
                return "battle", kind, template.format(*values), f"roundcall_{kind}"
        fixed = {
            "rd_flare00": ("round_effect", "Round-call flare overlay"),
            "rd_black00": ("round_overlay", "Round-call black overlay"),
            "rd_eff00": ("round_effect", "Round-call effect overlay"),
            "rd_noise00": ("round_overlay", "Round-call noise overlay"),
            "ko_player00": ("round_ko_player_marker", "KO player marker"),
            "ko_circle00": ("round_ko_effect", "KO circle effect"),
            "ko_cresent00": ("round_ko_effect", "KO crescent effect"),
            "ko_disk00": ("round_ko_effect", "KO disk effect"),
            "ko_flash00": ("round_ko_effect", "KO flash effect"),
            "ko_line00": ("round_ko_effect", "KO line effect"),
            "ko_winf00": ("round_ko_effect", "KO winner flare"),
            "ko_winner00": ("round_ko_marker", "KO winner marker"),
        }
        if stem.lower() in fixed:
            kind, role = fixed[stem.lower()]
            return "battle", kind, role, "roundcall_fixed"
        return "battle", "roundcall_asset", f"Round-call asset {stem}", "roundcall_generic"

    # Win screen.
    if low.startswith("grp/win_aa/"):
        match = re.search(r"win_chara(?:r|red)?_?(\d{2})(\d{2})", stem.lower())
        if match:
            code, variant = int(match.group(1)), int(match.group(2))
            red = "red/" in low or "charar" in stem.lower()
            color = "red-tinted " if red else ""
            return "result", "win_character_art", f"Win-screen {color}character art: slot {code:02d} ({char_name(code)}), variant {variant:02d}", "win_chara"
        patterns = [
            (r"win_name(\d+)", "win_name_graphic", "Win-screen name graphic {0:02d}"),
            (r"win_font(\d+)", "win_font_sheet", "Win-screen font sheet {0}"),
            (r"win_wave(\d+)", "win_effect", "Win-screen wave effect {0}"),
            (r"win_win(\d+)", "win_graphic", "Win emblem/art {0}"),
            (r"win_light(\d+)", "win_effect", "Win light effect {0}"),
            (r"win_line(\d+)", "win_overlay", "Win line overlay {0}"),
            (r"win_player(\d+)", "win_player_marker", "Win player marker {0}"),
            (r"win_spell(\d+)", "win_effect", "Win spell/effect overlay {0}"),
            (r"win_white(\d+)", "win_overlay", "Win white overlay {0}"),
        ]
        for pattern, kind, template in patterns:
            match = re.match(pattern, stem.lower())
            if match:
                return "result", kind, template.format(int(match.group(1))), f"win_{kind}"
        return "result", "win_asset", f"Win-screen asset {stem}", "win_generic"

    # Ranking.
    if low.startswith("grp/ranking_aa/"):
        match = re.match(r"rank_ch(\d{2})(\d{2})", stem.lower())
        if match:
            variant, code = int(match.group(1)), int(match.group(2))
            return "ranking", "ranking_character_art", f"Ranking character art: slot {code:02d} ({char_name(code)}), variant {variant:02d}", "ranking_char"
        patterns = [
            (r"rank_circle(\d+)", "ranking_circle", "Ranking circle/ring layer {0:02d}"),
            (r"rank_noise_m(\d+)", "ranking_noise_mask", "Ranking noise mask {0:02d}"),
            (r"rank_font(\d+)", "ranking_font_sheet", "Ranking font sheet {0:02d}"),
            (r"rank_line(\d+)", "ranking_rule", "Ranking row rule/bar {0:02d}"),
            (r"rank_name(\d+)", "ranking_name_graphic", "Ranking label/name graphic {0:02d}"),
            (r"rank_black(\d+)", "ranking_overlay", "Ranking black overlay {0}"),
            (r"rank_title(\d+)(?:_(\d+))?", "ranking_title_graphic", "Ranking title graphic {0}"),
            (r"rank_mode(\d+)", "ranking_mode_graphic", "Ranking mode graphic {0:02d}"),
        ]
        for pattern, kind, template in patterns:
            match = re.match(pattern, stem.lower())
            if match:
                values = tuple(int(group) for group in match.groups() if group is not None)
                return "ranking", kind, template.format(*values), f"ranking_{kind}"
        if "noise" in stem.lower():
            return "ranking", "ranking_noise", f"Ranking noise texture {stem}", "ranking_noise"
        return "ranking", "ranking_asset", f"Ranking asset {stem}", "ranking_generic"

    # Replay browser.
    if low.startswith("grp/replay/"):
        match = re.search(r"rip_cha(\d)p(?:_s)?_?(\d+)", stem.lower())
        if match:
            player, code = int(match.group(1)), int(match.group(2))
            small = "_s" in stem.lower() or "rep_cha_s/" in low
            size = "small " if small else ""
            return "replaySelect", "replay_character_portrait", f"Replay {size}character portrait: P{player} slot {code:02d} ({char_name(code)})", "replay_cha"
        patterns = [
            (r"rep_icon(\d+)", "replay_icon", "Replay file/menu icon {0:02d}"),
            (r"rep_win(\d+)", "replay_win_graphic", "Replay victory graphic {0:02d}"),
            (r"rep_info(\d+)", "replay_info_graphic", "Replay information panel graphic {0:02d}"),
        ]
        for pattern, kind, template in patterns:
            match = re.match(pattern, stem.lower())
            if match:
                return "replaySelect", kind, template.format(int(match.group(1))), f"replay_{kind}"
        if stem.lower() == "rep_bg":
            return "replaySelect", "replay_background", "Replay file selection background", "replay_bg"
        return "replaySelect", "replay_asset", f"Replay asset {stem}", "replay_generic"

    # Command list.
    if low.startswith("grp/command/"):
        match = re.match(r"com_cname(\d+)", stem.lower())
        if match:
            code = int(match.group(1))
            return "commandList", "command_character_name", f"Command-list character name graphic: slot {code:02d} ({char_name(code)})", "command_cname"
        match = re.match(r"sys_com(\d+)", stem.lower())
        if match:
            return "commandList", "command_system_icon", f"Command-list system icon/header {match.group(1)}", "command_syscom"
        if "/com_txt/" in low and extension.lower() in (".txt", ".~txt"):
            return "commandList", "command_text_marker", f"Command-list move definitions text: {stem}", "command_text"
        if stem.lower() == "commandcfg":
            return "commandList", "command_layout_config", "Command-list layout and mapping configuration", "command_config"
        return "commandList", "command_asset", f"Command-list asset {stem}", "command_generic"

    # Cut-in assets.
    if low.startswith("grp/cut/"):
        match = re.match(r"cut_(\d+)(\d+)", stem.lower())
        if match:
            code, variant = int(match.group(1)), int(match.group(2))
            return "versusSplash", "character_cutin_art", f"Character cut-in artwork: slot {code:02d} ({char_name(code)}), variant {variant:02d}", "cut_pattern"
        if "thumbs.db" in stem.lower():
            return "global", "metadata_artifact", "Windows thumbnail cache artifact", "metadata_artifact"
        return "versusSplash", "cutin_asset", f"Cut-in asset {stem}", "cut_generic"

    # Ending and staff roll.
    if low.startswith("grp/ending/"):
        match = re.match(r"ed_chabg(\d+)([a-z]?)_(\d+)", stem.lower())
        if match:
            code = int(match.group(1))
            suffix = match.group(2)
            return "credits", "ending_background", f"Ending background: {char_name(code)}, variant {match.group(3)}{suffix}", "ending_bg"
        if stem.lower().startswith("ed_staff"):
            return "credits", "credits_background", "Staff-roll background", "ending_staff_bg"
        if stem.lower() == "staffroll":
            return "credits", "credits_text_config", "Staff-roll layout and text configuration", "ending_staff_text"
        return "credits", "ending_asset", f"Ending asset {stem}", "ending_generic"

    # Challenger intro.
    if low.startswith("grp/challenger_aa/"):
        patterns = [
            (r"cha_emb(\d+)", "challenger_emblem", "Challenger emblem {0:02d}"),
            (r"cha_silh(\d+)", "challenger_silhouette", "Challenger silhouette {0:02d}"),
            (r"cha_font(\d+)", "challenger_font_sheet", "Challenger font sheet {0:02d}"),
            (r"cha_line(\d+)", "challenger_line", "Challenger line overlay {0:02d}"),
            (r"cha_title(\d+)", "challenger_title_graphic", "Challenger title graphic {0:02d}"),
        ]
        for pattern, kind, template in patterns:
            match = re.match(pattern, stem.lower())
            if match:
                return "battle", kind, template.format(int(match.group(1))), f"challenger_{kind}"
        fixed = {
            "cha_flare00": ("challenger_effect", "Challenger flare effect"),
            "cha_riple00": ("challenger_effect", "Challenger ripple effect"),
            "cha_noise00": ("challenger_overlay", "Challenger noise overlay"),
        }
        if stem.lower() in fixed:
            kind, role = fixed[stem.lower()]
            return "battle", kind, role, "challenger_fixed"
        return "battle", "challenger_asset", f"Challenger asset {stem}", "challenger_generic"

    # Continue and game over.
    if low.startswith("grp/continue_aa/"):
        patterns = [
            (r"continue_break(\d+)_0", "continue_break_effect", "Continue screen break effect frame {0:02d}"),
            (r"continue_crack(\d+)_0", "continue_crack_overlay", "Continue screen crack overlay frame {0:02d}"),
        ]
        for pattern, kind, template in patterns:
            match = re.match(pattern, stem.lower())
            if match:
                return "continue", kind, template.format(int(match.group(1))), f"continue_{kind}"
        fixed = {
            "continue_count00": ("continue_count_graphic", "Continue countdown graphic"),
            "continue_line00": ("continue_rule", "Continue screen horizontal rule"),
            "continue_logo00": ("continue_logo", "Continue screen logo"),
            "continue_noise00": ("continue_overlay", "Continue screen noise overlay"),
        }
        if stem.lower() in fixed:
            kind, role = fixed[stem.lower()]
            return "continue", kind, role, "continue_fixed"
        return "continue", "continue_asset", f"Continue asset {stem}", "continue_generic"
    if low.startswith("grp/gameover_aa/"):
        fixed = {
            "gameover_blood00": ("gameover_background", "Game-over blood overlay"),
            "gameover_line00": ("gameover_rule", "Game-over horizontal rule"),
            "gameover_logo00": ("gameover_logo", "Game-over logo"),
        }
        kind, role = fixed.get(stem.lower(), ("gameover_asset", f"Game-over asset {stem}"))
        return "continue", kind, role, "gameover_map"

    # Training, combo, wind demo, new effects.
    if low.startswith("grp/training/"):
        if stem.lower().startswith("tmfont") and extension == ".bmp":
            return "trainingMenu", "training_font_sheet", f"Training menu bitmap font sheet {stem[-2:]}", "training_font"
        if stem.lower() == "tmfont":
            return "trainingMenu", "training_font_config", "Training bitmap font configuration", "training_font_config"
        if stem.lower() == "training":
            return "trainingMenu", "training_text_config", "Training menu labels/descriptions", "training_config"
        return "trainingMenu", "training_asset", f"Training asset {stem}", "training_generic"
    if low.startswith("grp/combo/"):
        return "battle", "combo_counter_graphic", f"Combo-counter graphic {stem}", "combo_graphic"
    if low.startswith("grp/windemo/"):
        return "result", "win_quote_graphic", f"Win/demo quote graphic {stem}", "windemo_graphic"
    if low.startswith("grp/_newfx/"):
        return "battle", "effect_marker", f"NewFX effect texture {stem}", "newfx_effect"

    # Generic fallbacks.
    if extension in (".txt", ".ini", ".lst"):
        return "global", "ui_text_marker", f"UI text/config marker {path}", "generic_text"
    if extension in (".bmp", ".dds", ".png"):
        return "global", "ui_graphic", f"UI graphic {stem}", "generic_graphic"
    return "global", "ui_marker", f"UI marker {stem}", "generic_marker"
