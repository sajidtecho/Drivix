import React, { forwardRef, useImperativeHandle } from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';

export const PROVIDER_GOOGLE = 'google';
export const PROVIDER_DEFAULT = undefined;

export interface Region {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}

export interface MapViewProps {
  style?: ViewStyle | ViewStyle[];
  initialRegion?: Region;
  region?: Region;
  provider?: string;
  customMapStyle?: any[];
  showsUserLocation?: boolean;
  showsMyLocationButton?: boolean;
  showsCompass?: boolean;
  onRegionChangeComplete?: (region: Region) => void;
  children?: React.ReactNode;
}

export interface MapViewRef {
  animateToRegion: (region: Region, duration?: number) => void;
  fitToCoordinates: (coordinates?: any[], options?: any) => void;
}

const MapView = forwardRef<MapViewRef, MapViewProps>(({ style }, ref) => {
  useImperativeHandle(ref, () => ({
    animateToRegion: () => {
      // No-op on web preview; native map handles region animation on iOS/Android
    },
    fitToCoordinates: () => {
      // No-op on web preview
    },
  }));

  return (
    <View style={[styles.container, style]}>
      <Text style={styles.title}>Interactive Map Available on Mobile</Text>
      <Text style={styles.subtitle}>
        Use the Sites list or tap &ldquo;Google Maps&rdquo; above to explore live hub locations in your browser.
      </Text>
    </View>
  );
});

MapView.displayName = 'MapViewWebFallback';

export const Marker: React.FC<any> = () => null;
export const Callout: React.FC<any> = () => null;
export const Circle: React.FC<any> = () => null;
export const Polyline: React.FC<any> = () => null;
export const Polygon: React.FC<any> = () => null;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0c0e17',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  title: {
    color: '#FFC928',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    maxWidth: 320,
  },
});

export default MapView;
