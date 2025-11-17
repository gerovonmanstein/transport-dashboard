import { useState, useEffect, useRef } from 'react'
import { fetchSuggestions } from '../utils/api'

export default function Autocomplete({ value, onChange, onSelect, disabled }) {
  const [suggestions, setSuggestions] = useState([])
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [showDropdown, setShowDropdown] = useState(false)
  const [loading, setLoading] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const timeoutRef = useRef(null)
  const blurTimeoutRef = useRef(null)
  const cacheRef = useRef(new Map())
  const containerRef = useRef(null)

  useEffect(() => {
    if (!value || value.length < 1) {
      setSuggestions([])
      if (!isFocused) {
        setShowDropdown(false)
      }
      return
    }

    // Only fetch suggestions if input is focused
    if (!isFocused) {
      return
    }

    if (timeoutRef.current) clearTimeout(timeoutRef.current)
    
    const cacheKey = value.toLowerCase().trim()
    const cached = cacheRef.current.get(cacheKey)
    if (cached && Date.now() - cached.timestamp < 60000) {
      setSuggestions(cached.data)
      if (isFocused) {
        setShowDropdown(true)
      }
      return
    }

    setLoading(true)
    timeoutRef.current = setTimeout(async () => {
      try {
        const data = await fetchSuggestions(value)
        setSuggestions(data)
        if (isFocused) {
          setShowDropdown(true)
        }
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
  }, [value, isFocused])

  // Cleanup blur timeout on unmount
  useEffect(() => {
    return () => {
      if (blurTimeoutRef.current) clearTimeout(blurTimeoutRef.current)
    }
  }, [])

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
    setIsFocused(false)
  }

  const handleFocus = () => {
    setIsFocused(true)
    if (blurTimeoutRef.current) {
      clearTimeout(blurTimeoutRef.current)
      blurTimeoutRef.current = null
    }
    if (value && suggestions.length > 0) {
      setShowDropdown(true)
    }
  }

  const handleBlur = () => {
    setIsFocused(false)
    // Delay hiding dropdown to allow click events on suggestions to fire
    blurTimeoutRef.current = setTimeout(() => {
      setShowDropdown(false)
    }, 200)
  }

  // Hide dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setShowDropdown(false)
        setIsFocused(false)
      }
    }

    if (showDropdown) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => {
        document.removeEventListener('mousedown', handleClickOutside)
      }
    }
  }, [showDropdown])

  return (
    <div className="autocomplete-container" ref={containerRef}>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
        disabled={disabled}
        placeholder={disabled ? 'Waiting for services...' : 'Search station...'}
      />
      {showDropdown && isFocused && (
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

