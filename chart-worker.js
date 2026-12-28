import { chartRows } from './preflop-chart.js?v=0.53.5';

self.onmessage = ({ data }) => {
  for (const row of chartRows(data)) self.postMessage(row);
  self.close();
};
