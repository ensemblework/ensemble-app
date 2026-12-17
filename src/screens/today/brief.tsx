import * as WebBrowser from 'expo-web-browser';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { LoadingSkeleton } from '@/components/loading-skeleton';
import { colors, fonts, radius, space, type } from '@/theme';
import { haptics } from '@/utils/haptics';

import { briefModel, briefPreview, briefSectionMark, plainText, type BriefBlock, type BriefSection, type BriefSpan } from './brief-model';
import { TONES, type Tone } from './tones';

/**
 * The morning brief on Today: the brief routine's Markdown set as a lead (the next action, with a
 * soft blue edge) and short sections, each with a small coloured mark, bullets in its colour and bold
 * words brighter. A long brief shows its first part, then "Show full brief".
 */
export function BriefCard({ text, loading }: { text: string; loading: boolean }) {
  const model = useMemo(() => briefModel(text), [text]);
  const [open, setOpen] = useState(false);
  const preview = useMemo(() => briefPreview(model), [model]);
  const sections = open ? model.sections : preview.sections;

  return (
    <View style={styles.card}>
      {loading ? (
        <View style={{ gap: space.sm }}>
          <LoadingSkeleton height={16} />
          <LoadingSkeleton height={16} width="80%" />
          <LoadingSkeleton height={12} width="45%" />
        </View>
      ) : !model.lead.length && !model.sections.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={[styles.well, { backgroundColor: TONES.blue.wash }]}>
            <Icon name="sunrise" size={15} color={TONES.blue.color} />
          </View>
          <AppText variant="callout" style={{ color: colors.mu, flex: 1 }}>
            No brief yet. It arrives each morning.
          </AppText>
        </View>
      ) : (
        <>
          {model.lead.length > 0 ? (
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <View style={styles.leadEdge} />
              <View style={{ flex: 1, gap: space.sm }}>
                {model.lead.map((spans, index) => (
                  <Spans key={index} spans={spans} variant={index === 0 ? 'lead' : 'cardBody'} strong={colors.tx} base={index === 0 ? colors.tx : colors.tx2} />
                ))}
              </View>
            </View>
          ) : null}
          {sections.map((section, index) => (
            <Section key={`${index}-${section.title}`} section={section} index={index} divided={index > 0 || model.lead.length > 0} />
          ))}
          {preview.more ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={open ? 'Show less of the brief' : 'Show the full brief'}
              hitSlop={6}
              onPress={() => {
                haptics.select();
                setOpen((current) => !current);
              }}
              style={({ pressed }) => [styles.more, { opacity: pressed ? 0.6 : 1 }]}>
              <AppText variant="buttonSmall" style={{ color: colors.blue }}>
                {open ? 'Show less' : 'Show full brief'}
              </AppText>
              <Icon name={open ? 'chevronUp' : 'chevronDown'} size={14} color={colors.blue} />
            </Pressable>
          ) : null}
        </>
      )}
    </View>
  );
}

function Section({ section, index, divided }: { section: BriefSection; index: number; divided: boolean }) {
  const mark = briefSectionMark(section.title, index);
  const tone = TONES[mark.tone];
  return (
    <View style={[{ gap: 10 }, divided ? styles.divided : null]}>
      {section.title ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={[styles.well, { backgroundColor: tone.wash }]}>
            <Icon name={mark.icon} size={14} color={tone.color} />
          </View>
          <AppText variant="itemTitle" accessibilityRole="header" style={{ flex: 1 }}>
            {section.title}
          </AppText>
        </View>
      ) : null}
      <View style={{ gap: 7, paddingLeft: section.title ? 2 : 0 }}>
        {section.blocks.map((block, at) => (
          <Block key={at} block={block} tone={mark.tone} />
        ))}
      </View>
    </View>
  );
}

const LINE = type.cardBody.lineHeight;

function Block({ block, tone }: { block: BriefBlock; tone: Tone }) {
  if (block.kind === 'paragraph') return <Spans spans={block.spans} variant="cardBody" base={colors.tx2} strong={colors.tx} />;
  const color = TONES[tone].color;
  return (
    <View
      style={{ flexDirection: 'row', gap: 10, paddingLeft: block.depth * 18 }}
      accessible
      accessibilityLabel={`${block.done === true ? 'Done: ' : ''}${plainText(block.spans)}`}>
      <View style={{ width: 16, height: LINE, alignItems: 'center', justifyContent: 'center' }}>
        {block.done !== undefined ? (
          <Icon name={block.done ? 'checkboxChecked' : 'checkbox'} size={15} color={block.done ? colors.green : colors.mu} />
        ) : block.number !== undefined ? (
          <AppText variant="figure" style={{ color, fontSize: 13 }}>
            {block.number}
          </AppText>
        ) : (
          <View style={{ width: block.depth ? 5 : 6, height: block.depth ? 5 : 6, borderRadius: 3, backgroundColor: block.depth ? colors.mu2 : color }} />
        )}
      </View>
      <View style={{ flex: 1 }}>
        <Spans spans={block.spans} variant="cardBody" base={block.done ? colors.mu : colors.tx2} strong={colors.tx} />
      </View>
    </View>
  );
}

function openLink(href: string) {
  if (/^https?:\/\//i.test(href)) void WebBrowser.openBrowserAsync(href);
}

/** One paragraph or item: bold words brighter, inline code on a chip, links in blue. */
function Spans({ spans, variant, base, strong }: { spans: BriefSpan[]; variant: 'lead' | 'cardBody'; base: string; strong: string }) {
  return (
    <AppText variant={variant} selectable style={{ color: base }}>
      {spans.map((span, index) => (
        <AppText
          key={index}
          variant={variant}
          onPress={span.href && /^https?:\/\//i.test(span.href) ? () => openLink(span.href!) : undefined}
          style={[
            { color: base },
            span.bold ? { color: strong, fontWeight: '600' } : null,
            span.italic ? { fontStyle: 'italic' } : null,
            span.code ? { fontFamily: fonts.mono, fontSize: 13, backgroundColor: colors.inlineChip, color: colors.tx } : null,
            span.href ? { color: colors.blue } : null,
          ]}>
          {span.text}
        </AppText>
      ))}
    </AppText>
  );
}

const styles = {
  card: {
    marginHorizontal: space.screen,
    marginTop: space.md,
    padding: space.lg,
    gap: space.lg,
    borderRadius: radius.xl,
    borderCurve: 'continuous',
    backgroundColor: colors.s1,
    borderWidth: 1,
    borderColor: colors.line,
  },
  leadEdge: { width: 3, borderRadius: 2, backgroundColor: colors.blueLine },
  well: { width: 26, height: 26, borderRadius: radius.xs + 2, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  divided: { paddingTop: space.lg, borderTopWidth: 1, borderTopColor: colors.line },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 32 },
} as const;
