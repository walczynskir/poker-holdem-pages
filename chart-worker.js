import { chartRows } from './preflop-chart.js?v=0.56.2';

self.onmessage = ({ data }) => {
  for (const row of chartRows(data)) self.postMessage(row);
  self.close();
};
