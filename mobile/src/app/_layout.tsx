import { colores } from '@/tema/tokens';
import { Outfit_400Regular } from '@expo-google-fonts/outfit/400Regular';
import { Outfit_500Medium } from '@expo-google-fonts/outfit/500Medium';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { Outfit_700Bold } from '@expo-google-fonts/outfit/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function DisposicionRaiz() {
  const [listas, error] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
  });

  useEffect(() => {
    if (listas || error) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [listas, error]);

  if (!listas && !error) return null;

  return (
    <View style={estilos.marco}>
      <StatusBar style="dark" />
      <View style={estilos.columna}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colores.rubor },
            animation: 'slide_from_right',
          }}
        />
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  marco: {
    flex: 1,
    backgroundColor: colores.oscuro,
    alignItems: 'center',
  },
  columna: {
    flex: 1,
    width: '100%',
    maxWidth: 480,
    backgroundColor: colores.rubor,
  },
});
