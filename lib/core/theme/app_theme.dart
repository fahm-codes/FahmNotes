import 'package:flutter/material.dart';

enum FahmThemePreset {
  coral,
  sunsetAmber,
  electricIndigo,
  cobaltTangerine,
}

class FahmThemeMeta {
  final FahmThemePreset preset;
  final String name;
  final Color primary;
  final Color secondary;

  const FahmThemeMeta({
    required this.preset,
    required this.name,
    required this.primary,
    required this.secondary,
  });
}

class AppTheme {
  static const Color bgDark = Color(0xFF0A0A0D);
  static const Color surfaceDark = Color(0xFF141419);
  static const Color glassFill = Color(0xCC18181F);
  static const Color glassBorder = Color(0x1FFFFFFF);
  static const Color textPrimary = Color(0xFFF4F5F8);
  static const Color textSecondary = Color(0xFF9EA3B3);
  static const Color danger = Color(0xFFF87171);

  static const List<FahmThemeMeta> presets = [
    FahmThemeMeta(
      preset: FahmThemePreset.coral,
      name: 'Coral',
      primary: Color(0xFFFF6B6B),
      secondary: Color(0xFFFFA07A),
    ),
    FahmThemeMeta(
      preset: FahmThemePreset.sunsetAmber,
      name: 'Sunset Amber',
      primary: Color(0xFFFF9F43),
      secondary: Color(0xFFFFD166),
    ),
    FahmThemeMeta(
      preset: FahmThemePreset.electricIndigo,
      name: 'Electric Indigo',
      primary: Color(0xFF7C83FF),
      secondary: Color(0xFF5EEAD4),
    ),
    FahmThemeMeta(
      preset: FahmThemePreset.cobaltTangerine,
      name: 'Cobalt Tangerine',
      primary: Color(0xFF3B82F6),
      secondary: Color(0xFFFF8C42),
    ),
  ];

  static FahmThemeMeta metaFor(FahmThemePreset preset) {
    return presets.firstWhere(
      (p) => p.preset == preset,
      orElse: () => presets.first,
    );
  }

  static ThemeData build(FahmThemePreset preset) {
    final meta = metaFor(preset);
    final scheme = ColorScheme.dark(
      primary: meta.primary,
      secondary: meta.secondary,
      surface: surfaceDark,
      error: danger,
      onPrimary: Colors.black,
      onSecondary: Colors.black,
      onSurface: textPrimary,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: scheme,
      scaffoldBackgroundColor: bgDark,
      canvasColor: bgDark,
      cardColor: glassFill,
      dividerColor: glassBorder,
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        foregroundColor: textPrimary,
        centerTitle: false,
      ),
      textTheme: const TextTheme(
        headlineMedium: TextStyle(
          color: textPrimary,
          fontSize: 26,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.5,
        ),
        titleLarge: TextStyle(
          color: textPrimary,
          fontSize: 20,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
        ),
        titleMedium: TextStyle(
          color: textPrimary,
          fontSize: 15.5,
          fontWeight: FontWeight.w600,
        ),
        bodyMedium: TextStyle(
          color: textPrimary,
          fontSize: 14.5,
          height: 1.5,
        ),
        bodySmall: TextStyle(
          color: textSecondary,
          fontSize: 12.5,
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: const Color(0x14FFFFFF),
        hintStyle: const TextStyle(color: textSecondary),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: glassBorder),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: glassBorder),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: meta.primary, width: 1.4),
        ),
      ),
    );
  }
}
