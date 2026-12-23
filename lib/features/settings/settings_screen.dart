import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/state/theme_controller.dart';
import '../../core/state/vault_controller.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets/glass_card.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final themeCtrl = context.watch<ThemeController>();
    final vault = context.watch<VaultController>();
    final accent = themeCtrl.meta.primary;

    return Scaffold(
      backgroundColor: Colors.transparent,
      body: SafeArea(
        bottom: false,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 14, 20, 110),
          children: [
            Text('Settings', style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: 18),

            // 4 Signature FahmWorld Dark Glassmorphic Themes
            const Text(
              'FAHMWORLD ACCENT THEME',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w700,
                letterSpacing: 1.1,
                color: AppTheme.textSecondary,
              ),
            ),
            const SizedBox(height: 10),
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                crossAxisSpacing: 10,
                mainAxisSpacing: 10,
                childAspectRatio: 2.15,
              ),
              itemCount: AppTheme.presets.length,
              itemBuilder: (context, i) {
                final meta = AppTheme.presets[i];
                final selected = themeCtrl.preset == meta.preset;
                return GlassCard(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  borderColor: selected ? meta.primary : AppTheme.glassBorder,
                  onTap: () => themeCtrl.setPreset(meta.preset),
                  child: Row(
                    children: [
                      Container(
                        width: 24,
                        height: 24,
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          gradient: LinearGradient(
                            colors: [meta.primary, meta.secondary],
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          meta.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                            color: selected ? meta.primary : AppTheme.textPrimary,
                          ),
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),

            const SizedBox(height: 22),

            // Vault Info
            GlassCard(
              child: Row(
                children: [
                  Icon(Icons.shield_outlined, color: accent),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Local-First Private Storage',
                          style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${vault.notes.length} Markdown (.md) notes · ${vault.folders.length} folders · Offline only',
                          style: const TextStyle(fontSize: 12, color: AppTheme.textSecondary),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),

            const SizedBox(height: 16),

            // Exclusive Builder Credit
            GlassCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Icon(Icons.auto_awesome_rounded, color: accent, size: 18),
                      const SizedBox(width: 8),
                      const Text(
                        'FahmNotes v1.0.0',
                        style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Built by Md Fahmid Hasan Sunny (fahm-codes)',
                    style: TextStyle(color: AppTheme.textPrimary, fontSize: 13),
                  ),
                  const SizedBox(height: 2),
                  const Text(
                    'FahmWorld Personal App Ecosystem · MIT License',
                    style: TextStyle(color: AppTheme.textSecondary, fontSize: 12),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
