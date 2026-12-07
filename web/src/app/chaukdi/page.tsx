import type { Metadata } from 'next';
import ChaukdiGame from '../../components/ChaukdiGame';

export const metadata: Metadata = {
  title: 'Chaukdi — Find Four Groups of Four | Wordbaazi',
  description:
    'Play Chaukdi, a free daily word-grouping puzzle from Wordbaazi. Sort 16 words into four hidden groups of four — cricket, Bollywood, food, wordplay and more.',
  alternates: { canonical: 'https://wordbaazi.com/chaukdi' },
};

export default function Page() {
  return <ChaukdiGame />;
}
