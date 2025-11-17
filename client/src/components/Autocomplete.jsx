import { useState, useEffect, useRef } from 'react'
import { fetchSuggestions } from '../utils/api'

export default function Autocomplete({ value, onChange, onSelect, disabled }) {
  const [suggestions, setSuggestions] = useState([])
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [showDropdown, setShowDropdown] = useState(false)
  const [loading, setLoading] = useState(false)
  const timeoutRef = useRef(null)
  const cacheRef = useRef(new Map())

  useEffect(() => {
    if (!value || value.length < 1) {
      setSuggestions([])
      setShowDropdown(false)
      return
    }

    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    
    const cacheKey = value.toLowerCase().trim()
    const cached = cacheRef.current.get(cacheKey)
    if (cached && Date.now() - cached.timestamp < 60000) {
      setSuggestions(cached.data)
      setShowDropdown(true)
      return
    }

    setLoading(true)
    timeoutRef.current = setTimeout(async () => {
      try {
        const data = await fetchSuggestions(value)
        setSuggestions(data)
        setShowDropdown(true)
        cacheRef.current.set(cacheKey, { data, timestamp: Date.now() })
        if (cacheRef.current.size > 200) {
          const first = cacheRef.current.keys().next().value
          cacheRef.current.delete(first)
        }
      } catch (error) {
        console.error('Autocomplete error:', error)
        setSuggestions([])
      } finally {
        setLoading(false)
      }
    }, 300)

    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [value])

  const handleKeyDown = (e) => {
    if (!showDropdown || suggestions.length === 0) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex(prev => Math.min(prev + 1, suggestions.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex(prev => Math.max(prev - 1, -1))
    } else if (e.key === 'Enter' && selectedIndex >= 0) {
      e.preventDefault()
      handleSelect(suggestions[selectedIndex])
    } else if (e.key === 'Escape') {
      setShowDropdown(false)
    }
  }

  const handleSelect = (suggestion) => {
    if (!suggestion) return
    onSelect(suggestion)
    onChange(suggestion.name)
    setShowDropdown(false)
    setSelectedIndex(-1)
  }

  return (
    <div className="autocomplete-container">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => value && setShowDropdown(true)}
        disabled={disabled}
        placeholder={disabled ? 'Waiting for services...' : 'Search station...'}
      />
      {showDropdown && (
        <div className="autocomplete-dropdown">
          {loading ? (
            <div className="autocomplete-item">Loading...</div>
          ) : suggestions.length === 0 ? (
            <div className="autocomplete-item">No stations found</div>
          ) : (
            suggestions.map((suggestion, index) => (
              <div
                key={`${suggestion.stopId || suggestion.name}-${index}`}
                className={`autocomplete-item ${index === selectedIndex ? 'selected' : ''}`}
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  handleSelect(suggestion)
                }}
                onMouseDown={(e) => {
                  e.preventDefault()
                  handleSelect(suggestion)
                }}
                onMouseEnter={() => setSelectedIndex(index)}
                style={{ cursor: 'pointer' }}
              >
                <div style={{ fontWeight: 500 }}>{suggestion.name}</div>
                {suggestion.stopId && (
                  <div style={{ fontSize: '0.8rem', color: '#6b7280', marginTop: '4px' }}>
                    ID: {suggestion.stopId}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

