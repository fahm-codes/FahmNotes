import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../theme/app_theme.dart';

class ThemeController extends ChangeNotifier {
  static const String _storageKey = 'fahmnotes_theme_preset';
  FahmThemePreset _preset = FahmThemePreset.electricIndigo;

  FahmThemePreset get preset => _preset;
  FahmThemeMeta get meta => AppTheme.metaFor(_preset);

  Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_storageKey);
    if (saved == null) return;
    _preset = FahmThemePreset.values.firstWhere(
      (p) => p.name == saved,
      orElse: () => FahmThemePreset.electricIndigo,
    );
    notifyListeners();
  }

  Future<void> setPreset(FahmThemePreset next) async {
    if (_preset == next) return;
    _preset = next;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_storageKey, next.name);
  }
}
