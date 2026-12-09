import { Redirect } from 'expo-router';
import { wordCraftBundled } from '../src/brand';
import { WordCraftStudio } from '../src/wordcraft-studio';

export default function WordCraftScreen() {
  return wordCraftBundled ? <WordCraftStudio /> : <Redirect href="/" />;
}
