import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import 'core/services/local_vault_service.dart';
import 'core/state/theme_controller.dart';
import 'core/state/vault_controller.dart';
import 'core/theme/app_theme.dart';
import 'core/widgets/floating_nav_bar.dart';
import 'features/graph/graph_view_screen.dart';
import 'features/settings/settings_screen.dart';
import 'features/vault/vault_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setSystemUIOverlayStyle(
    const SystemUiOverlayStyle(
      statusBarColor: Colors.transparent,
      statusBarIconBrightness: Brightness.light,
      systemNavigationBarColor: AppTheme.bgDark,
      systemNavigationBarIconBrightness: Brightness.light,
    ),
  );

  final themeController = ThemeController();
  await themeController.load();

  final vaultController = VaultController(LocalVaultService());
  await vaultController.load();

  runApp(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<ThemeController>.value(value: themeController),
        ChangeNotifierProvider<VaultController>.value(value: vaultController),
      ],
      child: const FahmNotesApp(),
    ),
  );
}

class FahmNotesApp extends StatelessWidget {
  const FahmNotesApp({super.key});

  @override
  Widget build(BuildContext context) {
    final preset = context.watch<ThemeController>().preset;
    return MaterialApp(
      title: 'FahmNotes',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.build(preset),
      home: const _HomeShell(),
    );
  }
}

class _HomeShell extends StatefulWidget {
  const _HomeShell();

  @override
  State<_HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<_HomeShell> {
  int _tabIndex = 0;

  @override
  Widget build(BuildContext context) {
    final accent = Theme.of(context).colorScheme.primary;
    final secondary = Theme.of(context).colorScheme.secondary;

    final pages = [
      const VaultScreen(),
      const GraphViewScreen(),
      const VaultScreen(searchFocusMode: true),
      const SettingsScreen(),
    ];

    return Scaffold(
      extendBody: true,
      body: Stack(
        children: [
          // Subtle FahmWorld ambient dark glow
          Positioned.fill(
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: AppTheme.bgDark,
                gradient: RadialGradient(
                  center: const Alignment(-0.7, -0.8),
                  radius: 1.3,
                  colors: [
                    accent.withValues(alpha: 0.14),
                    AppTheme.bgDark,
                  ],
                ),
              ),
            ),
          ),
          Positioned(
            right: -90,
            bottom: -60,
            child: IgnorePointer(
              child: Container(
                width: 240,
                height: 240,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: secondary.withValues(alpha: 0.06),
                ),
              ),
            ),
          ),
          IndexedStack(
            index: _tabIndex,
            children: pages,
          ),
          Align(
            alignment: Alignment.bottomCenter,
            child: FloatingNavBar(
              currentIndex: _tabIndex,
              onTap: (idx) => setState(() => _tabIndex = idx),
            ),
          ),
        ],
      ),
    );
  }
}
