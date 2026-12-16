import React from 'react';
import { Autocomplete, TextField, Chip } from '@mui/material';
import { wordToRegex, regexToLabel } from '../api.js';

// Chip input for filter words. Values are regex pieces; typed words are converted safely.
export default function KeywordInput({ value, onChange, color, label, placeholder, helperText }) {
  return (
    <Autocomplete
      multiple
      freeSolo
      options={[]}
      value={value}
      onChange={(e, next) => {
        const out = [];
        for (const v of next) {
          const piece = value.includes(v) ? v : wordToRegex(v);
          if (piece && !out.includes(piece)) out.push(piece);
        }
        onChange(out);
      }}
      renderTags={(tags, getTagProps) =>
        tags.map((t, i) => {
          const { key, ...rest } = getTagProps({ index: i });
          return (
            <Chip
              key={key}
              {...rest}
              label={regexToLabel(t)}
              title={t}
              sx={{ bgcolor: color, color: '#fff', '& .MuiChip-deleteIcon': { color: 'rgba(255,255,255,.75)' } }}
            />
          );
        })
      }
      renderInput={(params) => (
        <TextField {...params} label={label} placeholder={placeholder} helperText={helperText} />
      )}
    />
  );
}
