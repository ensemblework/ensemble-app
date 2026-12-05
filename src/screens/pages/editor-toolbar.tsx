import type { ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import type { BlockKind, MarkKind, PageEditorState } from '@/dom/page-editor/commands';
import { colors, radius, space } from '@/theme';
import { haptics } from '@/utils/haptics';

/**
 * The page's editing toolbar, docked on the keyboard (as Notion and Apple Notes do on the
 * iPhone): insert (blocks), Aa (text styles), checklist, mention, indent, outdent, undo, redo,
 * and a key to put the keyboard away. Insert and Aa open their panel above the bar, so the
 * keyboard and the caret stay where they are. Text styles live only here: with the keyboard
 * down there is no line being written.
 */

export type ToolbarPanel = 'insert' | 'style' | null;

export const TOOLBAR_HEIGHT = 48;

const MARKS: { key: MarkKind; icon: IconName; label: string }[] = [
  { key: 'bold', icon: 'bold', label: 'Bold' },
  { key: 'italic', icon: 'italic', label: 'Italic' },
  { key: 'underline', icon: 'underline', label: 'Underline' },
  { key: 'strike', icon: 'strikethrough', label: 'Strikethrough' },
  { key: 'code', icon: 'inlineCode', label: 'Inline code' },
];

const STYLES: { key: BlockKind; label: string }[] = [
  { key: 'paragraph', label: 'Text' },
  { key: 'heading1', label: 'Heading 1' },
  { key: 'heading2', label: 'Heading 2' },
  { key: 'heading3', label: 'Heading 3' },
  { key: 'bulletList', label: 'Bulleted list' },
  { key: 'orderedList', label: 'Numbered list' },
  { key: 'taskList', label: 'Checklist' },
  { key: 'blockquote', label: 'Quote' },
  { key: 'codeBlock', label: 'Code' },
];

const tap = haptics.select;

type ToolbarProps = {
  ui: PageEditorState | null;
  panel: ToolbarPanel;
  onPanel: (panel: ToolbarPanel) => void;
  onChecklist: () => void;
  onMention: () => void;
  onIndent: () => void;
  onOutdent: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDone: () => void;
};

export function KeyboardToolbar({ ui, panel, onPanel, onChecklist, onMention, onIndent, onOutdent, onUndo, onRedo, onDone }: ToolbarProps) {
  return (
    <View style={{ height: TOOLBAR_HEIGHT, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.s1, borderTopWidth: 1, borderTopColor: colors.line }}>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', paddingHorizontal: space.xs, gap: 2 }} style={{ flex: 1 }}>
        <ToolButton icon="insertBlock" label="Insert a block" active={panel === 'insert'} onPress={() => onPanel(panel === 'insert' ? null : 'insert')} />
        <ToolButton icon="textFormat" label="Text style" active={panel === 'style'} onPress={() => onPanel(panel === 'style' ? null : 'style')} />
        <ToolButton icon="checklist" label="Checklist" active={ui?.block === 'taskList'} onPress={onChecklist} />
        <ToolButton icon="at" label="Mention" onPress={onMention} />
        <ToolButton icon="outdent" label="Outdent" disabled={!ui?.canOutdent} onPress={onOutdent} />
        <ToolButton icon="indent" label="Indent" disabled={!ui?.canIndent} onPress={onIndent} />
        <ToolButton icon="undo" label="Undo" disabled={!ui?.canUndo} onPress={onUndo} />
        <ToolButton icon="redo" label="Redo" disabled={!ui?.canRedo} onPress={onRedo} />
      </ScrollView>
      <View style={{ width: 1, height: 24, backgroundColor: colors.line }} />
      <ToolButton icon="keyboardDown" label="Done editing" onPress={onDone} />
    </View>
  );
}

function ToolButton({ icon, label, onPress, active = false, disabled = false }: { icon: IconName; label: string; onPress: () => void; active?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => ({
        width: 44,
        height: 40,
        borderRadius: radius.sm,
        borderCurve: 'continuous',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? colors.segmentOn : pressed ? colors.s3 : 'transparent',
        opacity: disabled ? 0.35 : 1,
      })}>
      <Icon name={icon} size={19} color={active ? colors.tx : colors.tx2} />
    </Pressable>
  );
}

/** Aa: marks on the selection, and what the line is. */
export function StylePanel({ ui, onMark, onBlock }: { ui: PageEditorState | null; onMark: (mark: MarkKind) => void; onBlock: (block: BlockKind) => void }) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: space.xs, padding: space.sm }}>
        {MARKS.map((mark) => {
          const on = Boolean(ui?.marks[mark.key]);
          return (
            <Pressable
              key={mark.key}
              accessibilityRole="button"
              accessibilityLabel={mark.label}
              accessibilityState={{ selected: on }}
              onPress={() => {
                tap();
                onMark(mark.key);
              }}
              style={({ pressed }) => ({
                flex: 1,
                height: 40,
                borderRadius: radius.sm,
                borderCurve: 'continuous',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: on ? colors.buttonLight : pressed ? colors.s3 : colors.s1,
              })}>
              <Icon name={mark.icon} size={17} color={on ? colors.buttonLightText : colors.tx} />
            </Pressable>
          );
        })}
      </View>
      <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingHorizontal: space.sm, paddingBottom: space.sm }}>
        {STYLES.map((style) => {
          const on = ui?.block === style.key;
          return (
            <Pressable
              key={style.key}
              accessibilityRole="button"
              accessibilityLabel={style.label}
              accessibilityState={{ selected: on }}
              onPress={() => {
                tap();
                onBlock(style.key);
              }}
              style={({ pressed }) => ({
                height: 34,
                paddingHorizontal: 13,
                borderRadius: radius.capsule,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: on ? colors.buttonLight : pressed ? colors.s3 : colors.s1,
              })}>
              <AppText variant="filterLabel" style={{ color: on ? colors.buttonLightText : colors.tx }}>
                {style.label}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </Card>
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        marginHorizontal: space.sm,
        marginBottom: space.sm,
        borderRadius: radius.lg,
        borderCurve: 'continuous',
        backgroundColor: colors.s2,
        borderWidth: 1,
        borderColor: colors.glassLine,
        overflow: 'hidden',
      }}>
      {children}
    </View>
  );
}
