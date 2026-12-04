// Only these reviewed products may be sent to the provider.
export const sentinelProducts = {
  ndvi: { dataset: 'sentinel-2-l2a', evalscript: `
      //VERSION=3
      function setup() {
        return {
          input: ["B04", "B08", "dataMask"],
          output: { bands: 4 }
        };
      }

      function evaluatePixel(sample) {
        let ndvi = (sample.B08 - sample.B04) / (sample.B08 + sample.B04);

        // Color mapping for NDVI values
        // Red: stressed vegetation, Green: healthy vegetation
        let r, g, b;
        if (ndvi < 0.1) {
          r = 0.8; g = 0.2; b = 0.2; // Red for stressed
        } else if (ndvi < 0.3) {
          r = 1.0; g = 0.8; b = 0.2; // Yellow-orange
        } else if (ndvi < 0.6) {
          r = 0.2; g = 0.8; b = 0.2; // Light green
        } else {
          r = 0.0; g = 0.5; b = 0.0; // Dark green for healthy
        }

        return [r, g, b, sample.dataMask];
      }
    ` },
  moisture: { dataset: 'sentinel-2-l2a', evalscript: `
      //VERSION=3
      function setup() {
        return {
          input: ["B8A", "B11", "dataMask"],
          output: { bands: 4 }
        };
      }

      function evaluatePixel(sample) {
        let moisture = (sample.B8A - sample.B11) / (sample.B8A + sample.B11);

        // Color mapping for moisture values
        // Red: dry areas, Green: wet areas
        let r, g, b;
        if (moisture > 0.3) {
          r = 1.0; g = 0.2; b = 0.2; // Red for dry
        } else if (moisture > 0.1) {
          r = 1.0; g = 0.8; b = 0.2; // Yellow-orange
        } else if (moisture > -0.1) {
          r = 0.4; g = 0.8; b = 0.2; // Light green
        } else {
          r = 0.0; g = 0.5; b = 0.0; // Dark green for wet
        }

        return [r, g, b, sample.dataMask];
      }
    ` },
  ndwi: { dataset: 'sentinel-2-l2a', evalscript: `
      //VERSION=3
      function setup() {
        return {
          input: ["B03", "B08", "dataMask"],
          output: { bands: 4 }
        };
      }

      function evaluatePixel(sample) {
        let ndwi = (sample.B03 - sample.B08) / (sample.B03 + sample.B08);

        // Color mapping for NDWI values
        // Blue: water bodies, Brown: land areas
        let r, g, b;
        if (ndwi > 0.3) {
          r = 0.0; g = 0.3; b = 1.0; // Blue for water
        } else if (ndwi > 0.1) {
          r = 0.2; g = 0.6; b = 0.8; // Light blue
        } else if (ndwi > -0.1) {
          r = 0.4; g = 0.7; b = 0.4; // Light green
        } else {
          r = 0.6; g = 0.4; b = 0.2; // Brown for land
        }

        return [r, g, b, sample.dataMask];
      }
    ` },
  flood: { dataset: 'sentinel-1-grd', evalscript: `
      //VERSION=3
      function setup() {
        return {
          input: ["VV", "VH", "dataMask"],
          output: { bands: 4 }
        };
      }

      function evaluatePixel(sample) {
        // Flood detection using VV/VH backscatter difference
        let floodIndex = 1.5 * (sample.VV - sample.VH);

        // Color mapping for flood detection
        // Blue: flooded areas, Gray: land areas
        let r, g, b;
        if (floodIndex < -0.1) {
          r = 0.0; g = 0.3; b = 1.0; // Blue for flood
        } else if (floodIndex < 0.1) {
          r = 0.2; g = 0.6; b = 0.8; // Light blue
        } else {
          r = 0.4; g = 0.4; b = 0.4; // Gray for land
        }

        return [r, g, b, sample.dataMask];
      }
    ` },
  falseColor: { dataset: 'sentinel-2-l2a', evalscript: `
      //VERSION=3
      function setup() {
        return {
          input: ["B08", "B04", "B03", "dataMask"],
          output: { bands: 4 }
        };
      }

      function evaluatePixel(sample) {
        // False color composite: NIR-Red-Green
        // Scale values to 0-1 range
        let r = sample.B08 / 10000; // NIR -> Red
        let g = sample.B04 / 10000; // Red -> Green
        let b = sample.B03 / 10000; // Green -> Blue

        // Apply contrast enhancement
        r = Math.min(1, Math.max(0, r * 2));
        g = Math.min(1, Math.max(0, g * 2));
        b = Math.min(1, Math.max(0, b * 2));

        return [r, g, b, sample.dataMask];
      }
    ` },
} as const;
