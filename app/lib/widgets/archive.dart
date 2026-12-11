import 'package:flutter/material.dart';

import '../game.dart';
import '../store.dart';
import '../theme.dart';
import 'google_button.dart';

const _months = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

/// "Aug 26, 2026" (or "Aug 26" without [year]) for puzzle [n].
String puzzleDateLabel(int n, {bool year = true}) {
  final d = puzzleDateFor(n);
  final base = '${_months[d.month - 1]} ${d.day}';
  return year ? '$base, ${d.year}' : base;
}

void showArchiveSheet(
  BuildContext context, {
  required int today,
  required int current,
  required Map<int, PuzzleResult> results,
  required ValueChanged<int> onPick,
  // Signed out (and sign-in is available): earlier puzzles ask for a sign-in first.
  bool signInToPlay = false,
  // Puzzles already started on this device stay open while signed out.
  bool Function(int n)? hasSaved,
  Future<bool> Function()? onSignIn,
}) {
  showModalBottomSheet(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(12))),
    builder: (context) => FractionallySizedBox(
      heightFactor: 0.93,
      child: _Archive(
          today: today,
          current: current,
          results: results,
          onPick: onPick,
          signInToPlay: signInToPlay && onSignIn != null,
          hasSaved: hasSaved,
          onSignIn: onSignIn),
    ),
  );
}

class _Archive extends StatefulWidget {
  const _Archive(
      {required this.today,
      required this.current,
      required this.results,
      required this.onPick,
      required this.signInToPlay,
      this.hasSaved,
      this.onSignIn});

  final int today;
  final int current;
  final Map<int, PuzzleResult> results;
  final ValueChanged<int> onPick;
  final bool signInToPlay;
  final bool Function(int n)? hasSaved;
  final Future<bool> Function()? onSignIn;

  @override
  State<_Archive> createState() => _ArchiveState();
}

class _ArchiveState extends State<_Archive> {
  static const _muted = Color(0xFF9AA2AF);

  final _scroll = ScrollController();

  // The earlier puzzle a signed-out player tapped; it opens once they sign in.
  int? _wanted;

  int get today => widget.today;
  int get current => widget.current;
  Map<int, PuzzleResult> get results => widget.results;
  bool get _asks => widget.signInToPlay && today > 1;

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  bool _locked(int n) =>
      widget.signInToPlay &&
      n != today &&
      results[n] == null &&
      !(widget.hasSaved?.call(n) ?? false);

  void _ask(int n) {
    setState(() => _wanted = n);
    // The note sits under today's row at the top of the list.
    _scroll.animateTo(0,
        duration: const Duration(milliseconds: 250), curve: Curves.easeOut);
  }

  Future<void> _signIn() async {
    final n = _wanted;
    final ok = await widget.onSignIn!();
    if (!ok || !mounted || n == null) return;
    Navigator.pop(context);
    widget.onPick(n);
  }

  Widget _note() {
    final n = _wanted;
    return Padding(
      padding: EdgeInsets.only(top: n == null ? 4 : 10, bottom: n == null ? 12 : 18),
      child: Column(
        children: [
          Text(
            n == null
                ? 'Sign in to play earlier puzzles.'
                : 'Sign in to play #$n and every earlier puzzle.',
            textAlign: TextAlign.center,
            style: TextStyle(
                fontSize: 13, color: n == null ? const Color(0xFF6B7280) : ink),
          ),
          if (n != null) ...[
            const SizedBox(height: 10),
            GoogleSignInButton(onPressed: _signIn),
          ],
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Align(
            alignment: Alignment.centerRight,
            child: IconButton(
              icon: const Icon(Icons.close, color: ink, size: 26),
              onPressed: () => Navigator.pop(context),
            ),
          ),
          const Center(
            child: Text('ARCHIVE',
                style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    letterSpacing: 0.5,
                    color: ink)),
          ),
          const SizedBox(height: 12),
          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
              controller: _scroll,
              itemCount: today + (_asks ? 1 : 0),
              itemBuilder: (context, i) {
                if (_asks && i == 1) return _note();
                final n = today - i + (_asks && i > 1 ? 1 : 0);
                return _row(context, n);
              },
            ),
          ),
        ],
      ),
    );
  }

  Widget _row(BuildContext context, int n) {
    final r = results[n];
    final isCurrent = n == current;
    final locked = _locked(n);
    final String statusText;
    final Color statusColor;
    if (r == null) {
      statusText = 'Play';
      statusColor = locked ? _muted : correctTeal;
    } else if (r.won) {
      statusText = 'Solved in ${r.guesses}';
      statusColor = correctTeal;
    } else {
      statusText = 'Not solved';
      statusColor = const Color(0xFF9AA2AF);
    }
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(10),
          side: isCurrent
              ? BorderSide(color: correctTeal, width: 2)
              : const BorderSide(color: emptyBorder),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(10),
          onTap: () {
            if (locked) return _ask(n);
            Navigator.pop(context);
            widget.onPick(n);
          },
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
            child: Row(
              children: [
                SizedBox(
                  width: 44,
                  child: Text('#$n',
                      style: TextStyle(
                          fontWeight: FontWeight.bold,
                          fontSize: 15,
                          color: locked ? _muted : ink)),
                ),
                Expanded(
                  child: Text(
                    n == today ? 'Today' : puzzleDateLabel(n),
                    style:
                        const TextStyle(fontSize: 15, color: Color(0xFF6B7280)),
                  ),
                ),
                Text(statusText,
                    style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                        color: statusColor)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
