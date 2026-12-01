import React, { useState } from 'react'

import styles from '../styles/HideableTally.css'
import Icon from './Icon'
import { singleLetterLogoUrl } from '../util/assets'
import { isTrustedEvent } from '../util/events'

const HideableTally = ({
  children,
  hide = false,
  clickFn = () => {}
}) => {
  const [show, setShow] = useState(!hide)

  const handleClick = (event) => {
    if (!isTrustedEvent(event)) {
      return
    }
    setShow(!show)
    clickFn(show)
  }

  return (
    <div className={styles.tally}>
      {show
        ? (
          <>
            {children}
            <div className={styles.hideContainer} onClick={handleClick}>
              <div className={styles.openingArrow}><Icon type='openingArrow' /></div>
              <div>hide</div>
            </div>
          </>
          )
        : (
          <div className={styles.logoContainer} onClick={handleClick}>
            <div className={styles.closingArrow}>
              <Icon type='closingCaret' />
            </div>
            <img
              className={styles.logoSingleLetter}
              src={singleLetterLogoUrl()}
              alt='Scite logo'
            />
          </div>
          )}
    </div>
  )
}

export default HideableTally
