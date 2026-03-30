'use client';

import { useCallback, useRef, useEffect, useState } from 'react';

interface AddressMapProps {
  address: string;
  onAddressChange: (address: string) => void;
  onLocationSelect?: (lat: number, lng: number) => void;
  defaultCenter?: { lat: number; lng: number };
}

export default function AddressMap({ 
  address, 
  onAddressChange, 
  onLocationSelect,
  defaultCenter = { lat: 12.6392, lng: -8.0029 }
}: AddressMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showResults, setShowResults] = useState(false);

  useEffect(() => {
    const loadLeaflet = async () => {
      if (typeof window === 'undefined') return;

      const L = await import('leaflet');
      
      if (!mapRef.current || mapInstanceRef.current) return;

      const map = L.map(mapRef.current).setView([defaultCenter.lat, defaultCenter.lng], 13);
      
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);

      const icon = L.icon({
        iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
        iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
        shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34],
        shadowSize: [41, 41]
      });

      const marker = L.marker([defaultCenter.lat, defaultCenter.lng], { 
        draggable: true,
        icon 
      }).addTo(map);

      marker.on('dragend', (e) => {
        const pos = e.target.getLatLng();
        reverseGeocode(pos.lat, pos.lng);
        if (onLocationSelect) {
          onLocationSelect(pos.lat, pos.lng);
        }
      });

      map.on('click', (e: any) => {
        marker.setLatLng(e.latlng);
        reverseGeocode(e.latlng.lat, e.latlng.lng);
        if (onLocationSelect) {
          onLocationSelect(e.latlng.lat, e.latlng.lng);
        }
      });

      mapInstanceRef.current = map;
      markerRef.current = marker;
      setIsMapLoaded(true);
    };

    loadLeaflet();
  }, []);

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=fr`
      );
      const data = await response.json();
      if (data.display_name) {
        onAddressChange(data.display_name);
      }
    } catch (err) {
      console.error('Reverse geocode error:', err);
    }
  };

  const searchAddress = async (query: string) => {
    if (!query || query.length < 3) {
      setSearchResults([]);
      return;
    }

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5&accept-language=fr`
      );
      const data = await response.json();
      setSearchResults(data);
      setShowResults(true);
    } catch (err) {
      console.error('Search error:', err);
    }
  };

  const selectResult = (result: any) => {
    const lat = parseFloat(result.lat);
    const lng = parseFloat(result.lon);
    
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setView([lat, lng], 15);
    }
    
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
    }
    
    onAddressChange(result.display_name);
    
    if (onLocationSelect) {
      onLocationSelect(lat, lng);
    }
    
    setShowResults(false);
    setSearchQuery('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <div style={{ position: 'relative' }}>
        <input
          type="text"
          placeholder="Rechercher une adresse..."
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            searchAddress(e.target.value);
          }}
          onFocus={() => searchQuery.length >= 3 && setShowResults(true)}
          style={{
            width: '100%',
            padding: '0.75rem',
            fontSize: '1rem',
            borderRadius: '0.5rem',
            border: '1px solid #ddd',
            boxSizing: 'border-box',
          }}
        />
        {showResults && searchResults.length > 0 && (
          <div style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            backgroundColor: 'white',
            border: '1px solid #ddd',
            borderRadius: '0.5rem',
            boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
            zIndex: 1000,
            maxHeight: '200px',
            overflowY: 'auto',
          }}>
            {searchResults.map((result, index) => (
              <div
                key={index}
                onClick={() => selectResult(result)}
                style={{
                  padding: '0.75rem',
                  cursor: 'pointer',
                  borderBottom: index < searchResults.length - 1 ? '1px solid #eee' : 'none',
                }}
                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f5f5f5'}
                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'white'}
              >
                <div style={{ fontSize: '0.9rem', fontWeight: 500 }}>{result.display_name.split(',')[0]}</div>
                <div style={{ fontSize: '0.8rem', color: '#666' }}>{result.display_name.split(',').slice(1, 3).join(',')}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      
      <div 
        ref={mapRef}
        style={{ 
          width: '100%', 
          height: '300px', 
          borderRadius: '0.5rem',
          border: '1px solid #ddd',
          backgroundColor: '#f5f5f5'
        }}
      />
      
      <div style={{
        padding: '0.75rem',
        backgroundColor: '#e3f2fd',
        borderRadius: '0.5rem',
        fontSize: '0.85rem',
        color: '#1565c0'
      }}>
        <p style={{ margin: 0 }}>
          💡 Cliquez sur la carte ou recherchez une adresse pour la sélectionner.<br/>
          Vous pouvez déplacer le marqueur pour ajuster la position exacte.
        </p>
      </div>

      {address && (
        <div style={{
          padding: '0.75rem',
          backgroundColor: '#f5f5f5',
          borderRadius: '0.5rem',
          fontSize: '0.9rem',
        }}>
          <strong>Adresse sélectionnée:</strong><br/>
          {address}
        </div>
      )}
    </div>
  );
}
