import {
  unitFactors, getDisplayUnit, setDisplayUnit, displayLength, lengthLabel,
  measurement, measurementError, updateLineLength
} from './units.js';

Object.assign(window, {
  unitFactors, setDisplayUnit, displayLength, lengthLabel,
  measurement, measurementError, updateLineLength,
  displayUnit: getDisplayUnit()
});
