import { chartRows } from './preflop-chart.js?v=0.64.0';

self.onmessage = ({ data }) => {
  for (const row of chartRows(data)) self.postMessage(row);
  self.close();
};
