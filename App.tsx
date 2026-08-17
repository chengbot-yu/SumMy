import { StatusBar } from 'expo-status-bar';
import Navigation from './src/navigation/RootNavigator';

export default function App() {
  return (
    <>
      <Navigation />
      <StatusBar style="auto" />
    </>
  );
}
