/// Result sharing: renders a spoiler-free card (wordmark, score, coloured
/// grid without letters) to a PNG and hands it to the system share sheet.
library;

import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:share_plus/share_plus.dart';

import 'game.dart';
import 'theme.dart';

const _site = 'wordbaazi.com';

// Card geometry in image pixels; mirrors web/src/game/share.ts.
const _width = 1080.0;
const _tile = 150.0;
const _gap = 16.0;
const _radius = 30.0;
const _gridTop = 330.0;
const _footer = 170.0;

String _score(GameState g) =>
    g.status == GameStatus.won ? '${g.guesses.length}' : 'X';

/// "Wordbaazi #92 5/6", or "X/6" for a loss.
String shareText(GameState g) => 'Wordbaazi #${g.puzzleNumber} ${_score(g)}/6';

Future<Uint8List> renderShareCard(GameState g) async {
  final rows = g.guesses.length;
  final height = _gridTop + rows * _tile + (rows - 1) * _gap + _footer;

  final recorder = ui.PictureRecorder();
  final canvas = Canvas(recorder);
  canvas.drawRect(
      Rect.fromLTWH(0, 0, _width, height), Paint()..color = Colors.white);

  void centered(InlineSpan span, double top) {
    final tp = TextPainter(text: span, textDirection: TextDirection.ltr)
      ..layout();
    tp.paint(canvas, Offset((_width - tp.width) / 2, top));
    tp.dispose();
  }

  centered(
    TextSpan(
      style: const TextStyle(
          fontSize: 96, fontWeight: FontWeight.w800, color: ink, height: 1),
      children: [
        const TextSpan(text: 'Word'),
        TextSpan(text: 'baazi', style: TextStyle(color: correctTeal)),
      ],
    ),
    78,
  );
  centered(
    TextSpan(
      text: '#${g.puzzleNumber}  ·  ${_score(g)}/6',
      style: const TextStyle(
          fontSize: 60, fontWeight: FontWeight.w700, color: ink, height: 1),
    ),
    206,
  );

  final gridLeft = (_width - (5 * _tile + 4 * _gap)) / 2;
  for (var r = 0; r < rows; r++) {
    final states = g.evalRow(r);
    for (var c = 0; c < states.length; c++) {
      final color = switch (states[c]) {
        TileState.correct => correctTeal,
        TileState.present => presentMarigold,
        TileState.absent => absentSlate,
      };
      canvas.drawRRect(
        RRect.fromRectAndRadius(
          Rect.fromLTWH(gridLeft + c * (_tile + _gap),
              _gridTop + r * (_tile + _gap), _tile, _tile),
          const Radius.circular(_radius),
        ),
        Paint()..color = color,
      );
    }
  }

  centered(
    const TextSpan(
      text: _site,
      style: TextStyle(
          fontSize: 44,
          fontWeight: FontWeight.w600,
          color: Color(0xFF64748B),
          height: 1),
    ),
    height - 104,
  );

  final picture = recorder.endRecording();
  final image = await picture.toImage(_width.round(), height.round());
  final data = await image.toByteData(format: ui.ImageByteFormat.png);
  picture.dispose();
  image.dispose();
  return data!.buffer.asUint8List();
}

/// Opens the system share sheet with the result card. [origin] anchors the
/// popover on iPad, where the sheet needs a source rect.
Future<void> shareResult(GameState g, {Rect? origin}) async {
  final png = await renderShareCard(g);
  await SharePlus.instance.share(ShareParams(
    text: '${shareText(g)}\nhttps://$_site',
    files: [XFile.fromData(png, mimeType: 'image/png')],
    fileNameOverrides: ['wordbaazi-${g.puzzleNumber}.png'],
    sharePositionOrigin: origin,
  ));
}
