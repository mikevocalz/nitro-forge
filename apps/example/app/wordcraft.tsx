import { Redirect } from 'expo-router';
import { wordCraftAvailable } from '../src/brand';
import { WordCraftStudio } from '../src/wordcraft-studio';

export default function WordCraftScreen() {
  return wordCraftAvailable ? <WordCraftStudio /> : <Redirect href="/" />;
}
