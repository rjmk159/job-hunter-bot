import React from 'react';
import { Card, CardContent, Typography, Box } from '@mui/material';

export default function StatCard({ value, label, gradient, icon }) {
  return (
    <Card sx={{ background: gradient, color: '#fff', border: 0 }}>
      <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
        <Box sx={{ bgcolor: 'rgba(255,255,255,.22)', borderRadius: 3, p: 1.2, display: 'flex' }}>{icon}</Box>
        <Box>
          <Typography variant="h4" sx={{ fontWeight: 800, lineHeight: 1 }}>{value}</Typography>
          <Typography variant="body2" sx={{ opacity: 0.9, mt: 0.5 }}>{label}</Typography>
        </Box>
      </CardContent>
    </Card>
  );
}
